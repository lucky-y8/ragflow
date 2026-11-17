package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"

	"ragflow/custom/related"
	"ragflow/custom/search"
	"ragflow/internal/entity"
	"ragflow/internal/permission"
	"ragflow/internal/storage"

	"gorm.io/gorm"
)

type storageAddress func(context.Context, *entity.Document) (string, string, error)
type getObject func(context.Context, string, string, ...string) ([]byte, error)
type structuredResponse struct {
	Total         int                 `json:"total"`
	Page          int                 `json:"page"`
	PageSize      int                 `json:"page_size"`
	Records       structuredRecords   `json:"records"`
	Coverage      search.Coverage     `json:"coverage"`
	RelatedErrors []related.FileError `json:"related_excel_errors"`
}
type structuredRecords struct {
	Documents []structuredDocument `json:"documents"`
}
type structuredDocument struct {
	*search.Record
	DocumentID       string         `json:"document_id"`
	DocumentName     string         `json:"document_name"`
	InitialRegCertNo string         `json:"initial_reg_cert_no"`
	DatasetID        string         `json:"dataset_id"`
	RelatedFiles     []related.File `json:"related_excel_files,omitempty"`
}

func pdfRegCertNo(name string) string {
	if !strings.EqualFold(filepath.Ext(name), ".pdf") {
		return ""
	}
	return search.InitialRegCertNo(name)
}
func matchingWorkbook(name, certNo string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return certNo != "" && (ext == ".xlsx" || ext == ".xls") && search.InitialRegCertNo(name) == certNo
}
func attachRelated(ctx context.Context, db *gorm.DB, result search.StructuredResult, locate storageAddress) structuredResponse {
	store := storage.GetStorageFactory().GetStorage()
	var get getObject
	if store != nil {
		get = store.Get
	}
	files, failures := collectRelated(ctx, db, result.Coverage.Documents, locate, get)
	return buildStructuredResponse(result, files, failures)
}

func buildStructuredResponse(result search.StructuredResult, files []related.File, failures []related.FileError) structuredResponse {
	response := structuredResponse{Total: result.Total, Page: result.Page, PageSize: result.PageSize, Records: structuredRecords{Documents: []structuredDocument{}}, Coverage: result.Coverage, RelatedErrors: failures}
	byPDF := map[string][]related.File{}
	for _, file := range files {
		byPDF[file.PDFDocumentID] = append(byPDF[file.PDFDocumentID], file)
	}
	seen := map[string]bool{}
	for _, record := range result.Records {
		document := structuredDocument{Record: &record, DocumentID: record.DocumentID, DocumentName: record.DocumentName, InitialRegCertNo: record.InitialRegCertNo, DatasetID: record.DatasetID}
		if !seen[record.DocumentID] {
			document.RelatedFiles = byPDF[record.DocumentID]
		}
		seen[record.DocumentID] = true
		response.Records.Documents = append(response.Records.Documents, document)
	}
	// Attachments cover all matching PDFs even when their records are on another page.
	for _, document := range result.Coverage.Documents {
		if !seen[document.DocumentID] && len(byPDF[document.DocumentID]) > 0 {
			response.Records.Documents = append(response.Records.Documents, structuredDocument{DocumentID: document.DocumentID, DocumentName: document.DocumentName, InitialRegCertNo: document.InitialRegCertNo, DatasetID: document.DatasetID, RelatedFiles: byPDF[document.DocumentID]})
			seen[document.DocumentID] = true
		}
	}
	return response
}

// Associations use all matching PDFs in the query scope, independent of record pagination.
func collectRelated(ctx context.Context, db *gorm.DB, coverage []search.DocumentCoverage, locate storageAddress, get getObject) ([]related.File, []related.FileError) {
	files := []related.File{}
	failures := []related.FileError{}
	checker := permission.NewDatabaseChecker(db)
	seenPDFs := map[string]bool{}
	remaining := 32 << 20
	type cached struct {
		sheets []related.Sheet
		err    error
	}
	cache := map[string]cached{}
	for _, pdf := range coverage {
		certNo := pdfRegCertNo(pdf.DocumentName)
		if pdf.MatchedRecords == 0 || certNo == "" || seenPDFs[pdf.DocumentID] {
			continue
		}
		addError := func(docID, name, code, message string) {
			failures = append(failures, related.FileError{PDFDocumentID: pdf.DocumentID, InitialRegCertNo: certNo, DocumentID: docID, DocumentName: name, Code: code, Message: message})
		}
		seenPDFs[pdf.DocumentID] = true
		if err := ctx.Err(); err != nil {
			addError("", "", "cancelled", "Related Excel loading did not finish.")
			continue
		}
		// Revalidate the dataset because attachment reads happen after the index scan.
		if err := checker.CheckResource(ctx, permission.ResourceRef{Kind: permission.ResourceKindDataset, ID: pdf.DatasetID}, permission.OperationUse); err != nil {
			addError("", "", "access_denied", "Related Excel access is unavailable.")
			continue
		}
		var candidates []entity.Document
		if err := db.WithContext(ctx).Where("kb_id = ? AND status = ? AND (LOWER(name) LIKE ? OR LOWER(name) LIKE ?)", pdf.DatasetID, "1", "%.xlsx", "%.xls").Order("id").Find(&candidates).Error; err != nil {
			addError("", "", "lookup_failed", "Unable to look up related Excel documents.")
			continue
		}
		for _, doc := range candidates {
			if doc.Name == nil || !matchingWorkbook(*doc.Name, certNo) {
				continue
			}
			if err := checker.CheckResource(ctx, permission.ResourceRef{Kind: permission.ResourceKindDocument, ID: doc.ID}, permission.OperationRead); err != nil {
				// Do not disclose the identity of a workbook the caller cannot read.
				addError("", "", "access_denied", "Related Excel access is unavailable.")
				continue
			}
			cachedFile, ok := cache[doc.ID]
			if !ok {
				cachedFile.sheets, cachedFile.err = readWorkbook(ctx, doc, locate, get)
				if cachedFile.err != nil || len(cachedFile.sheets) == 0 {
					cache[doc.ID] = cachedFile
				}
			}
			if cachedFile.err != nil {
				addError(doc.ID, *doc.Name, "read_failed", cachedFile.err.Error())
				continue
			}
			if len(cachedFile.sheets) == 0 {
				continue
			}
			file := related.File{PDFDocumentID: pdf.DocumentID, DocumentID: doc.ID, DocumentName: *doc.Name, InitialRegCertNo: certNo, Sheets: cachedFile.sheets}
			encoded, err := json.Marshal(file)
			if err != nil || len(encoded) > remaining {
				cache[doc.ID] = cached{err: errors.New("Related Excel data exceeds the response capacity. No partial workbook was returned.")}
				addError(doc.ID, *doc.Name, "response_limit", "Related Excel data exceeds the response capacity. No partial workbook was returned.")
				continue
			}
			cache[doc.ID] = cachedFile
			remaining -= len(encoded)
			files = append(files, file)
		}
	}
	return files, failures
}
func readWorkbook(ctx context.Context, doc entity.Document, locate storageAddress, get getObject) ([]related.Sheet, error) {
	if err := ctx.Err(); err != nil {
		return nil, errors.New("Related Excel loading did not finish.")
	}
	if doc.Size > related.MaxFileBytes {
		return nil, errors.New("Workbook exceeds the file size limit.")
	}
	if locate == nil || get == nil {
		return nil, errors.New("Original file storage is unavailable.")
	}
	bucket, key, err := locate(ctx, &doc)
	if err != nil {
		return nil, errors.New("Unable to locate the original Excel file.")
	}
	data, err := get(ctx, bucket, key)
	if err != nil {
		return nil, errors.New("Unable to read the original Excel file.")
	}
	return related.Read(ctx, *doc.Name, data)
}
