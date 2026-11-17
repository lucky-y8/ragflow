package search

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestInitialRegCertNo(t *testing.T) {
	for name, want := range map[string]string{
		"01476218000178728497_老版_初始登记_质押.pdf": "01476218000178728497",
		"老版_初始登记_质押_01476218000178728491.pdf": "01476218000178728491",
		"00123_登记.PDF":       "00123",
		"明细_00123.XLSX":      "00123",
		"00123_明细.xls":       "00123",
		"00123_登记_00123.pdf": "00123",
		"00123_登记_00456.pdf": "",
		"登记_00123_附件.pdf":    "",
		"编号00123_登记.pdf":     "",
		"登记_00123号.pdf":      "",
		"１２３_登记.pdf":         "",
		"00123.pdf":          "",
		"00123_.pdf":         "",
		"_00123.pdf":         "",
		"登记.pdf":             "",
		"":                   "",
	} {
		t.Run(name, func(t *testing.T) {
			if got := InitialRegCertNo(name); got != want {
				t.Fatalf("got %q, want %q", got, want)
			}
		})
	}
}

func TestSearchReturnsFilenameRegistrationNumber(t *testing.T) {
	for name, want := range map[string]string{
		"01476218000178728497_老版_初始登记_质押.pdf": "01476218000178728497",
		"老版_初始登记_质押_01476218000178728491.pdf": "01476218000178728491",
		"未编号.pdf": "",
	} {
		t.Run(name, func(t *testing.T) {
			documents := Documents{"pdf": {DatasetID: "kb", Name: name}, "unindexed": {DatasetID: "kb", Name: "清单_00123.xlsx"}}
			hits := []Hit{{ID: "chunk", Source: Source{DocumentID: "pdf", DatasetID: "kb", Content: "转让财产描述：示例值\n备注：其他内容"}}}
			request := Request{Keywords: []string{"转让财产描述"}, FieldKeywords: []string{"转让财产描述"}, Page: 1, PageSize: 10, CaseSensitive: true}
			keyword, err := Keyword(t.Context(), hitsOf(hits), documents, request)
			if err != nil {
				t.Fatal(err)
			}
			if len(keyword.Chunks) != 1 || len(keyword.Documents) != 1 || keyword.Chunks[0].InitialRegCertNo != want || keyword.Documents[0].InitialRegCertNo != want {
				t.Fatalf("keyword registration numbers: %+v", keyword)
			}
			structured, err := Structured(t.Context(), hitsOf(hits), documents, request)
			if err != nil {
				t.Fatal(err)
			}
			if len(structured.Records) != 1 || structured.Records[0].InitialRegCertNo != want || len(structured.Coverage.Documents) != 2 || structured.Coverage.Documents[0].InitialRegCertNo != want || structured.Coverage.Documents[1].InitialRegCertNo != "00123" {
				t.Fatalf("structured registration numbers: %+v", structured)
			}
			for _, result := range []any{keyword, structured} {
				encoded, err := json.Marshal(result)
				if err != nil || !strings.Contains(string(encoded), `"initial_reg_cert_no":"`+want+`"`) {
					t.Fatalf("number must be present as an exact JSON string: %s %v", encoded, err)
				}
			}
		})
	}
}
