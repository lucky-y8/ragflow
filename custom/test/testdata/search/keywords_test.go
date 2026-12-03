package search

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func TestMultipleKeywordValidation(t *testing.T) {
	for _, test := range []struct {
		body       string
		structured bool
	}{
		{`{"question":"a","keywords":["b"]}`, false},
		{`{"keywords":[]}`, false},
		{`{"keywords":[null]}`, false},
		{`{"keywords":["  "]}`, false},
		{`{"keywords":["a",1]}`, false},
		{`{"keywords":["a"],"match_mode":"AND"}`, false},
		{`{"keywords":["a"],"match_mode":null}`, false},
		{`{"field_keywords":[]}`, true},
		{`{"field_keywords":["a"],"field_keyword":"b"}`, true},
		{`{"field_keywords":["a"],"filters":[]}`, true},
		{`{"field_keywords":["a"],"match_mode":"all"}`, true},
	} {
		body := strings.Replace(test.body, "{", `{"dataset_ids":["kb"],`, 1)
		if _, err := ParseRequest([]byte(body), test.structured); err == nil {
			t.Errorf("accepted invalid request %s", body)
		}
	}
	for _, structured := range []bool{false, true} {
		key, limit := "keywords", 256
		if structured {
			key, limit = "field_keywords", 128
		}
		for _, terms := range [][]string{make([]string, 21), {strings.Repeat("字", limit+1)}} {
			for i := range terms {
				if terms[i] == "" {
					terms[i] = "a"
				}
			}
			body, _ := json.Marshal(map[string]any{"dataset_ids": []string{"kb"}, key: terms})
			if _, err := ParseRequest(body, structured); err == nil {
				t.Fatalf("accepted oversized %s", key)
			}
		}
	}
	r, err := ParseRequest([]byte(`{"dataset_ids":["kb"],"keywords":[" ABC ","abc","a,b"],"case_sensitive":false}`), false)
	if err != nil || !reflect.DeepEqual(r.Keywords, []string{"ABC", "a,b"}) || r.MatchMode != "any" {
		t.Fatalf("normalization: %+v %v", r, err)
	}
}

func TestKeywordsAllMatchWithinDocumentBeforePagination(t *testing.T) {
	docs := Documents{"a": {DatasetID: "kb", Name: "a.pdf"}, "b": {DatasetID: "kb", Name: "b.pdf"}, "c": {DatasetID: "kb", Name: "c.pdf"}}
	hits := []Hit{
		{ID: "a1", Source: Source{DatasetID: "kb", DocumentID: "a", Content: "设备"}},
		{ID: "a2", Source: Source{DatasetID: "kb", DocumentID: "a", Content: "抵押"}},
		{ID: "a3", Source: Source{DatasetID: "kb", DocumentID: "a", Content: "无关内容"}},
		{ID: "b1", Source: Source{DatasetID: "kb", DocumentID: "b", Content: "设备设备"}},
		{ID: "c1", Source: Source{DatasetID: "kb", DocumentID: "c", Content: "抵押"}},
	}
	r := Request{Keywords: []string{"设备", "抵押"}, MatchMode: "all", Page: 2, PageSize: 1, CaseSensitive: true}
	result, err := Keyword(t.Context(), hitsOf(hits), docs, r)
	if err != nil || result.Total != 2 || result.Stats.MatchedDocuments != 1 || result.Stats.Occurrences != 2 || len(result.Chunks) != 1 || result.Chunks[0].ID != "a2" {
		t.Fatalf("file AND/page: %+v %v", result, err)
	}
	if !reflect.DeepEqual(result.Chunks[0].MatchedKeywords, []string{"抵押"}) {
		t.Fatal("lost passage terms")
	}
	if !reflect.DeepEqual(result.Chunks[0].Stats.KeywordCounts, map[string]int{"设备": 0, "抵押": 1}) ||
		!reflect.DeepEqual(result.Stats.KeywordCounts, map[string]int{"设备": 1, "抵押": 1}) {
		t.Fatalf("unexpected counts on page two: %+v", result)
	}
	r.MatchMode = "any"
	result, err = Keyword(t.Context(), hitsOf(hits), docs, r)
	if err != nil || result.Total != 4 || result.Stats.MatchedDocuments != 3 {
		t.Fatalf("file OR: %+v %v", result, err)
	}
	if !reflect.DeepEqual(result.Stats.KeywordCounts, map[string]int{"设备": 3, "抵押": 2}) {
		t.Fatalf("global counts: %v", result.Stats.KeywordCounts)
	}
	want := map[string]map[string]int{
		"a": {"设备": 1, "抵押": 1},
		"b": {"设备": 2, "抵押": 0},
		"c": {"设备": 0, "抵押": 1},
	}
	for _, doc := range result.Documents {
		if !reflect.DeepEqual(doc.KeywordCounts, want[doc.DocumentID]) {
			t.Fatalf("%s counts: %v", doc.DocumentID, doc.KeywordCounts)
		}
	}
}

func TestMultipleKeywordOverlapAndLiteralText(t *testing.T) {
	docs := Documents{"d": {DatasetID: "kb", Name: "d.pdf"}}
	hits := []Hit{{ID: "h", Source: Source{DatasetID: "kb", DocumentID: "d", Content: "<合同编号> .* ABC"}}}
	r := Request{Keywords: []string{"合同", "合同编号", ".*", "abc", "ABC"}, Page: 1, PageSize: 10}
	result, err := Keyword(t.Context(), hitsOf(hits), docs, r)
	if err != nil || result.Stats.Occurrences != 4 || result.Stats.MatchedChars != 11 {
		t.Fatalf("overlap counts %+v %v", result.Stats, err)
	}
	if got := result.Chunks[0].Highlight; got != "&lt;<em>合同编号</em>&gt; <em>.*</em> <em>ABC</em>" {
		t.Fatalf("unsafe/overlapping highlight %s", got)
	}
	if !reflect.DeepEqual(result.Stats.KeywordCounts, map[string]int{"合同": 1, "合同编号": 1, ".*": 1, "abc": 1}) {
		t.Fatalf("overlap or normalized keyword counts: %v", result.Stats.KeywordCounts)
	}
}

func TestMultipleKeywordsKeepCellBoundariesAndDeduplication(t *testing.T) {
	docs := Documents{"d": {DatasetID: "kb", Name: "d.xlsx"}}
	hit := Hit{ID: "h1", Source: Source{DatasetID: "kb", DocumentID: "d", Content: "<table><tr><th>字段</th><th>备注</th></tr><tr><td>设备</td><td>抵押</td></tr></table>", Positions: [][]int{{1, 2, 2, 1, 2}}}}
	duplicate := hit
	duplicate.ID = "h2"
	r := Request{Keywords: []string{"设备", "抵押"}, MatchMode: "all", Page: 1, PageSize: 10, CaseSensitive: true}
	result, err := Keyword(t.Context(), hitsOf([]Hit{hit, duplicate}), docs, r)
	if err != nil || result.Stats.Occurrences != 2 || result.Stats.DeduplicatedOccurrences != 2 {
		t.Fatalf("cell dedup %+v %v", result, err)
	}
	once := map[string]int{"设备": 1, "抵押": 1}
	zero := map[string]int{"设备": 0, "抵押": 0}
	if len(result.Chunks) != 2 || !reflect.DeepEqual(result.Chunks[1].Stats.KeywordCounts, once) ||
		!reflect.DeepEqual(result.Chunks[1].CountedStats.KeywordCounts, zero) ||
		!reflect.DeepEqual(result.Documents[0].KeywordCounts, once) || !reflect.DeepEqual(result.Stats.KeywordCounts, once) {
		t.Fatalf("duplicate source per-keyword counts: %+v", result)
	}
	r.Keywords = []string{"设备\t抵押"}
	result, err = Keyword(t.Context(), hitsOf([]Hit{hit}), docs, r)
	if err != nil || result.Total != 0 {
		t.Fatal("joined separate cells")
	}
	if !reflect.DeepEqual(result.Stats.KeywordCounts, map[string]int{"设备\t抵押": 0}) {
		t.Fatalf("missing zero count: %v", result.Stats.KeywordCounts)
	}
}

func TestStructuredMultipleFieldsAcrossFormats(t *testing.T) {
	for _, test := range []struct {
		name, content string
		records       int
	}{
		{"table", "<table><tr><th>供应商名称</th><th>财产描述</th><th>备注</th></tr><tr><td>甲公司</td><td>设备</td><td>不返回</td></tr></table>", 1},
		{"text", "供应商名称：甲公司\n财产描述：设备\n备注：不返回", 1},
		{"inline", "<table><tr><td>供应商名称 甲公司</td></tr><tr><td>财产描述 设备</td></tr></table>", 2},
		{"rowform", "<table><tr><td>登记表</td><td></td></tr><tr><td>供应商名称</td><td>甲公司</td></tr><tr><td>财产描述</td><td>设备</td></tr></table>", 2},
	} {
		t.Run(test.name, func(t *testing.T) {
			docs := Documents{"d": {DatasetID: "kb", Name: "50000309266600000100_初始登记.pdf"}}
			r := Request{FieldKeywords: []string{"供应商名称", "财产描述", "不存在"}, Page: 1, PageSize: 1, CaseSensitive: true}
			hits := []Hit{{ID: "h", Source: Source{DatasetID: "kb", DocumentID: "d", Content: test.content}}}
			result, err := Structured(t.Context(), hitsOf(hits), docs, r)
			if err != nil || result.Total != test.records || len(result.Records) != 1 || result.Coverage.MatchedDocuments != 1 || result.Coverage.Documents[0].MatchedRecords != test.records {
				t.Fatalf("multiple fields/page/coverage %+v %v", result, err)
			}
			if _, ok := result.Records[0].Fields["备注"]; ok {
				t.Fatal("returned unrequested field")
			}
			if test.records == 1 && len(result.Records[0].MatchedFields) != 2 {
				t.Fatal("split or lost fields from one record")
			}
		})
	}
}
