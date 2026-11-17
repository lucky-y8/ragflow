package search

import (
	"reflect"
	"slices"
	"strings"
	"testing"
)

const mergedForm = `<table><tbody>
<tr><th colspan="4">填表人/基本信息</th></tr>
<tr><td>填表人名称</td><td colspan="3">示例公司</td></tr>
<tr><td>登记期限</td><td>12个月</td><td>登记到期日</td><td>2027-11-13</td></tr>
<tr><td colspan="4">转让财产信息</td></tr>
<tr><td colspan="2">融资合同号码</td><td colspan="2">00123</td></tr>
<tr><td>转让财产描述</td><td colspan="3">出质人“示例公司”基于商务合同产生的应收账款，<br/>全部转让给建设银行。</td></tr>
<tr><td>转让财产附件</td><td colspan="3"></td></tr>
<tr><td colspan="4">其他信息</td></tr>
<tr><td></td><td colspan="3">不属于描述的备注</td></tr>
</tbody></table>`

func queryForm(t *testing.T, content string, fields ...string) StructuredResult {
	t.Helper()
	hits := []Hit{{ID: "chunk", Source: Source{DocumentID: "doc", DatasetID: "kb", Content: content}}}
	result, err := Structured(t.Context(), hitsOf(hits), Documents{"doc": {DatasetID: "kb", Name: "123_登记.pdf"}}, Request{FieldKeywords: fields, Page: 1, PageSize: 100})
	if err != nil {
		t.Fatal(err)
	}
	return result
}

func TestMergedFormFieldValuesAndSources(t *testing.T) {
	result := queryForm(t, mergedForm, "转让财产描述", "融资合同号码", "转让财产附件", "填表人/基本信息")
	if result.Total != 2 || result.Coverage.Documents[0].MatchedRecords != 2 {
		t.Fatalf("unexpected matches: %+v", result)
	}
	if slices.Contains(result.Coverage.Documents[0].Limitations, "ambiguous_table") {
		t.Fatalf("unambiguous column spans rejected: %+v", result.Coverage)
	}
	want := []map[string]string{
		{"融资合同号码": "00123"},
		{"转让财产描述": "出质人“示例公司”基于商务合同产生的应收账款，\n全部转让给建设银行。"},
	}
	for i, record := range result.Records {
		if !reflect.DeepEqual(record.Fields, want[i]) || record.DocumentID != "doc" || !reflect.DeepEqual(record.SourceChunkIDs, []string{"chunk"}) || record.RowNumber == nil || *record.RowNumber != i+5 {
			t.Fatalf("lost value/order/source: %+v", record)
		}
	}
}

func TestMergedFormContinuationUsesExactColumnRange(t *testing.T) {
	for _, test := range []struct {
		name, rows, want string
	}{
		{"same range", `<tr><td>转让财产描述</td><td colspan="3">第一行</td></tr><tr><td></td><td colspan="3">第二行</td></tr>`, "第一行\n第二行"},
		{"partial span", `<tr><td>转让财产描述</td><td colspan="2">正文</td><td></td></tr>`, "正文"},
		{"different range", `<tr><td>转让财产描述</td><td colspan="3">第一行</td></tr><tr><td colspan="2"></td><td colspan="2">第二行</td></tr>`, ""},
		{"ragged continuation", `<tr><td>转让财产描述</td><td colspan="3">第一行</td></tr><tr><td></td><td colspan="2">第二行</td></tr>`, ""},
		{"adjacent values", `<tr><td>转让财产描述</td><td>行。</td><td colspan="2">被错置的正文</td></tr>`, ""},
		{"side by side fields", `<tr><td>转让财产描述</td><td>内容</td><td>金额</td><td>100</td></tr>`, ""},
		{"row span", `<tr><td rowspan="2">其他</td><td colspan="3">第一行</td></tr><tr><td>转让财产描述</td><td colspan="3">第二行</td></tr>`, ""},
	} {
		t.Run(test.name, func(t *testing.T) {
			content := `<table><tr><th colspan="4">登记表</th></tr><tr><td>名称</td><td colspan="3">甲</td></tr><tr><td>合同</td><td colspan="3">001</td></tr>` + test.rows + `</table>`
			result := queryForm(t, content, "转让财产描述")
			if test.want == "" {
				if result.Total != 0 || !slices.Contains(result.Coverage.Documents[0].Limitations, "ambiguous_table") {
					t.Fatalf("guessed ambiguous value: %+v", result)
				}
			} else if result.Total != 1 || result.Records[0].Fields["转让财产描述"] != test.want {
				t.Fatalf("lost continuation: %+v", result)
			}
		})
	}
}

func TestMergedFormRejectsMalformedSpans(t *testing.T) {
	for _, attribute := range []string{`colspan="0"`, `colspan="-1"`, `colspan="256"`, `colspan="257"`, `colspan="999999999999999"`, `colspan="x"`, `rowspan="0"`} {
		t.Run(attribute, func(t *testing.T) {
			content := strings.Replace(mergedForm, `colspan="3"`, attribute, 1)
			result := queryForm(t, content, "转让财产描述")
			if result.Total != 0 || !slices.Contains(result.Coverage.Documents[0].Limitations, "ambiguous_table") {
				t.Fatalf("accepted invalid span: %+v", result)
			}
		})
	}
	if parseTables(mergedForm, true).valid {
		t.Fatal("merged PDF tables must not be interpreted as indexed Excel cells")
	}
}

func TestMergedFormDoesNotAffectKeywordSearch(t *testing.T) {
	result, err := Keyword(t.Context(), hitsOf([]Hit{{ID: "chunk", Source: Source{DocumentID: "doc", Content: mergedForm}}}), Documents{"doc": {Name: "123_登记.pdf"}}, Request{Keywords: []string{"转让财产描述"}, Page: 1, PageSize: 100})
	if err != nil || result.Total != 1 || result.Stats.Occurrences != 1 {
		t.Fatalf("keyword result changed: %+v %v", result, err)
	}
}
