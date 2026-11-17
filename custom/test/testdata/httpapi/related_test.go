package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"testing"

	"ragflow/custom/related"
	"ragflow/custom/search"
	"ragflow/internal/entity"
	"ragflow/internal/permission"

	"github.com/xuri/excelize/v2"
)

func workbookBytes(t *testing.T, empty bool) []byte {
	t.Helper()
	book := excelize.NewFile()
	defer book.Close()
	book.SetCellValue("Sheet1", "A1", "合同编号")
	if !empty {
		book.SetCellValue("Sheet1", "A2", "00123")
	}
	book.NewSheet("备注")
	book.SetCellValue("备注", "A1", "内容")
	if !empty {
		book.SetCellValue("备注", "A2", "第二个 Sheet")
	}
	buffer, err := book.WriteToBuffer()
	if err != nil {
		t.Fatal(err)
	}
	return buffer.Bytes()
}
func TestRelatedWorkbooksScopeDeduplicationAndErrors(t *testing.T) {
	db := testDatabase(t)
	ctx := permission.WithIdentity(t.Context(), "reader", "")
	valid, invalid := "1", "0"
	prefix := "50000309266600000100_"
	inputs := []struct{ id, name, kb, status string }{
		{"xlsx", "清单_50000309266600000100.xlsx", "shared", valid},
		{"xls", prefix + "旧清单.XLS", "shared", valid},
		{"empty", prefix + "空表.xlsx", "shared", valid},
		{"broken", prefix + "损坏.xlsx", "shared", valid},
		{"wrong-prefix", "500003092666000001001_清单.xlsx", "shared", valid},
		{"wrong-suffix", "清单_500003092666000001001.xlsx", "shared", valid},
		{"wrong-dataset", prefix + "异库.xlsx", "foreign", valid},
		{"deleted-excel", prefix + "已删除.xlsx", "shared", invalid},
		{"not-excel", prefix + "文字.txt", "shared", valid},
	}
	for _, input := range inputs {
		doc := entity.Document{ID: input.id, KbID: input.kb, Name: stringPointer(input.name), Status: stringPointer(input.status)}
		doc.ParserConfig = entity.JSONMap{}
		doc.CreatedBy = "creator"
		if err := db.Create(&doc).Error; err != nil {
			t.Fatal(err)
		}
	}
	xls, err := os.ReadFile("../test/fixtures/multisheet.xls")
	if err != nil {
		t.Fatal(err)
	}
	data := map[string][]byte{"xlsx": workbookBytes(t, false), "xls": xls, "empty": workbookBytes(t, true), "broken": []byte("broken")}
	reads := map[string]int{}
	locate := func(_ context.Context, doc *entity.Document) (string, string, error) { return doc.KbID, doc.ID, nil }
	get := func(_ context.Context, bucket, key string, _ ...string) ([]byte, error) {
		if bucket != "shared" {
			t.Errorf("read crossed dataset: %s", bucket)
		}
		reads[key]++
		value, ok := data[key]
		if !ok {
			t.Fatalf("read unrelated workbook %s", key)
		}
		return value, nil
	}
	pdf := search.DocumentCoverage{DocumentID: "pdf", DocumentName: prefix + "初始登记.pdf", InitialRegCertNo: "50000309266600000100", DatasetID: "shared", MatchedRecords: 3}
	coverage := []search.DocumentCoverage{pdf, pdf, {DocumentID: "unmatched", DocumentName: prefix + "其他.pdf", DatasetID: "shared"}}
	files, failures := collectRelated(ctx, db, coverage, locate, get)
	if len(files) != 2 || len(failures) != 1 || failures[0].DocumentID != "broken" || failures[0].InitialRegCertNo != "50000309266600000100" {
		t.Fatalf("files %+v errors %+v", files, failures)
	}
	for _, file := range files {
		if file.PDFDocumentID != "pdf" || len(file.Sheets) < 2 || file.InitialRegCertNo != "50000309266600000100" {
			t.Fatalf("missing association/sheets %+v", file)
		}
	}
	for id, count := range reads {
		if count != 1 {
			t.Errorf("read %s %d times", id, count)
		}
	}
	if len(reads) != 4 {
		t.Fatalf("unexpected reads %+v", reads)
	}
	pdf.DocumentID = "another-pdf"
	pdf.DocumentName = "初始登记_50000309266600000100.pdf"
	coverage = append(coverage, pdf)
	reads = map[string]int{}
	files, _ = collectRelated(ctx, db, coverage, locate, get)
	if len(files) != 4 || reads["xlsx"] != 1 {
		t.Fatalf("same workbook was not reused for distinct PDFs: files %d reads %+v", len(files), reads)
	}
	result := search.StructuredResult{Total: 6, Page: 2, PageSize: 1, Records: []search.Record{{ID: "current-page", DocumentID: pdf.DocumentID, DocumentName: pdf.DocumentName, InitialRegCertNo: pdf.InitialRegCertNo, DatasetID: pdf.DatasetID, Fields: map[string]string{"财产描述": "设备"}}}, Coverage: search.Coverage{Documents: []search.DocumentCoverage{coverage[0], pdf, coverage[2]}}}
	response := buildStructuredResponse(result, files, failures)
	encoded, err := json.Marshal(response)
	if err != nil {
		t.Fatal(err)
	}
	var output map[string]any
	if err := json.Unmarshal(encoded, &output); err != nil {
		t.Fatal(err)
	}
	if _, exists := output["related_excel_files"]; exists {
		t.Fatal("workbooks must only be nested under documents")
	}
	if output["total"] != float64(6) || output["page"] != float64(2) {
		t.Fatal("grouping changed pagination")
	}
	documents := output["records"].(map[string]any)["documents"].([]any)
	if len(documents) != 2 {
		t.Fatalf("want current-page result and off-page attachment document, got %d", len(documents))
	}
	for index, value := range documents {
		document := value.(map[string]any)
		if _, exists := document["records"]; exists {
			t.Fatal("fields must be directly under records.documents[]")
		}
		if document["initial_reg_cert_no"] != pdf.InitialRegCertNo || document["dataset_id"] != "shared" {
			t.Fatal("document metadata missing")
		}
		if index == 0 {
			if document["id"] != "current-page" || document["document_id"] != pdf.DocumentID || document["document_name"] != pdf.DocumentName || document["fields"].(map[string]any)["财产描述"] != "设备" {
				t.Fatal("current-page record lost its fields or source document")
			}
		} else if _, exists := document["fields"]; exists {
			t.Fatal("attachment-only document must omit record fields")
		}
		attached, ok := document["related_excel_files"].([]any)
		if !ok || len(attached) != 2 {
			t.Fatalf("document %v has %d workbooks, want 2", document["document_id"], len(attached))
		}
		for _, value := range attached {
			file := value.(map[string]any)
			if file["pdf_document_id"] != document["document_id"] || file["initial_reg_cert_no"] != "50000309266600000100" {
				t.Fatalf("incorrect workbook parent: %v", file)
			}
		}
	}
	scanned := output["coverage"].(map[string]any)["documents"].([]any)
	if len(scanned) != 3 {
		t.Fatal("scan coverage changed")
	}
	for _, value := range scanned {
		document := value.(map[string]any)
		if document["records"] != nil || document["fields"] != nil || document["related_excel_files"] != nil {
			t.Fatal("coverage must contain scan statistics only")
		}
	}
}

func TestStructuredDocumentsKeepAllRowsAndAttachOnce(t *testing.T) {
	result := search.StructuredResult{
		Total: 3, Page: 1, PageSize: 10,
		Records: []search.Record{
			{ID: "a1", DocumentID: "a", DocumentName: "001_登记.pdf", Fields: map[string]string{"描述": "第一条"}},
			{ID: "a2", DocumentID: "a", DocumentName: "001_登记.pdf", Fields: map[string]string{"描述": "第二条"}},
			{ID: "b1", DocumentID: "b", DocumentName: "001_登记.pdf", Fields: map[string]string{"描述": "其他知识库"}},
		},
		Coverage: search.Coverage{Documents: []search.DocumentCoverage{
			{DocumentID: "a", DocumentName: "001_登记.pdf", DatasetID: "first"},
			{DocumentID: "b", DocumentName: "001_登记.pdf", DatasetID: "second"},
		}},
	}
	files := []related.File{{PDFDocumentID: "a", DocumentID: "excel", Sheets: []related.Sheet{{Name: "Sheet1", Rows: []map[string]string{{"编号": "001"}}}}}}
	response := buildStructuredResponse(result, files, nil)
	if len(response.Records.Documents) != 3 {
		t.Fatal("documents with multiple records lost rows")
	}
	for i, doc := range response.Records.Documents {
		if doc.ID != result.Records[i].ID || doc.Fields["描述"] != result.Records[i].Fields["描述"] || doc.DocumentID != result.Records[i].DocumentID {
			t.Fatal("records were merged, overwritten or associated by filename")
		}
		encoded, err := json.Marshal(doc)
		if err != nil {
			t.Fatal(err)
		}
		var output map[string]any
		if err := json.Unmarshal(encoded, &output); err != nil {
			t.Fatal(err)
		}
		if i == 0 {
			if len(doc.RelatedFiles) != 1 || doc.RelatedFiles[0].DocumentID != "excel" {
				t.Fatal("first matching record lost attachments")
			}
		} else if _, exists := output["related_excel_files"]; exists {
			t.Fatal("record-only document included empty attachments")
		}
	}
}

func TestEmptyStructuredDocumentsAreAnArray(t *testing.T) {
	response := buildStructuredResponse(search.StructuredResult{}, nil, nil)
	encoded, err := json.Marshal(response.Records)
	if err != nil || string(encoded) != `{"documents":[]}` {
		t.Fatalf("empty result: %s, error: %v", encoded, err)
	}
}
func TestRelatedFailuresDoNotLoseSearchResults(t *testing.T) {
	db := testDatabase(t)
	coverage := []search.DocumentCoverage{{DocumentID: "pdf", DocumentName: "500_a.pdf", DatasetID: "shared", MatchedRecords: 1}}
	files, failures := collectRelated(t.Context(), db, coverage, nil, nil)
	if len(files) != 0 || len(failures) != 1 || failures[0].Code != "access_denied" || failures[0].DocumentID != "" {
		t.Fatalf("anonymous result %+v %+v", files, failures)
	}
	for name, want := range map[string]string{"500_a.pdf": "500", "500_a.PDF": "500", "a_00500.PDF": "00500", "500_a.xlsx": "", "a500_a.pdf": "", "500.pdf": ""} {
		if got := pdfRegCertNo(name); got != want {
			t.Errorf("%s => %s, want %s", name, got, want)
		}
	}
	if matchingWorkbook("5000_a.xlsx", "500") || matchingWorkbook("500_a.txt", "500") || matchingWorkbook("a.xlsx", "") || matchingWorkbook("00500_a.xlsx", "500") {
		t.Fatal("unrelated file matched")
	}
	doc := entity.Document{ID: "large", Name: stringPointer("500_a.xlsx"), Size: 33 << 20}
	if _, err := readWorkbook(t.Context(), doc, nil, nil); err == nil {
		t.Fatal("oversized file accepted")
	}
	doc.Size = 1
	badLocation := func(context.Context, *entity.Document) (string, string, error) {
		return "", "", errors.New("private storage path")
	}
	get := func(context.Context, string, string, ...string) ([]byte, error) {
		t.Fatal("storage read after location failure")
		return nil, nil
	}
	if _, err := readWorkbook(t.Context(), doc, badLocation, get); err == nil || err.Error() == "private storage path" {
		t.Fatal("location error was not contained")
	}
}
