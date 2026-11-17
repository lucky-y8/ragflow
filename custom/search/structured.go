package search

import (
	"context"
	"sort"
	"time"
)

// Structured extracts records and applies field lookups or AND filters within each record.
func Structured(ctx context.Context, hits Walk, documents Documents, r Request) (StructuredResult, error) {
	started := time.Now()
	ctx, cancel := context.WithTimeout(ctx, 240*time.Second)
	defer cancel()
	check := checkContext(ctx)
	result := StructuredResult{Page: r.Page, PageSize: r.PageSize, Records: []Record{}, Coverage: Coverage{Scope: "enabled_indexed_text", Documents: []DocumentCoverage{}}}
	begin := (r.Page - 1) * r.PageSize
	end := begin + r.PageSize
	scanned := map[string]bool{}
	filterFields := []string{}
	for _, filter := range r.Filters {
		filterFields = append(filterFields, filter.Field)
	}
	filterFields = unique(filterFields)
	keywords := r.fieldTerms()
	err := visitDocuments(hits, documents, check, func(id string, hits []Hit) error {
		scanned[id] = true
		doc := documents[id]
		records, limits, err := extractRecords(hits, doc, check, keywords, r.CaseSensitive)
		if err != nil {
			return err
		}
		coverage := DocumentCoverage{DocumentID: id, DocumentName: doc.Name, DatasetID: doc.DatasetID, ScannedChunks: len(hits), ExtractedRecords: len(records), InvalidValueFields: []string{}, Limitations: limits}
		coverage.InitialRegCertNo = InitialRegCertNo(doc.Name)
		invalidFields := map[string]bool{}
		for _, record := range records {
			if err := check(); err != nil {
				return err
			}
			fields := filterFields
			matched := false
			if len(keywords) > 0 {
				fields = matchingFields(record, keywords, r.CaseSensitive)
				matched = len(fields) > 0
			} else {
				var invalid []string
				matched, invalid = matchRecord(record, r.Filters, r.CaseSensitive)
				if len(invalid) > 0 {
					coverage.InvalidValueRecords++
				}
				for _, field := range invalid {
					invalidFields[field] = true
				}
			}
			if !matched {
				continue
			}
			coverage.MatchedRecords++
			result.Total++
			if begin < result.Total && result.Total <= end {
				record.ID = digest(id+":"+record.identity, 32)
				record.DocumentID = id
				record.DocumentName = doc.Name
				record.InitialRegCertNo = coverage.InitialRegCertNo
				record.DatasetID = doc.DatasetID
				record.MatchedFields = fields
				if len(keywords) > 0 {
					selected := map[string]string{}
					for _, field := range fields {
						selected[field] = record.Fields[field]
					}
					record.Fields = selected
				}
				result.Records = append(result.Records, record)
			}
		}
		if len(invalidFields) > 0 {
			coverage.Limitations = append(coverage.Limitations, "unparseable_typed_values")
		}
		coverage.InvalidValueFields = sortedKeys(invalidFields)
		if coverage.MatchedRecords > 0 {
			result.Coverage.MatchedDocuments++
		}
		result.Coverage.ScannedChunks += len(hits)
		result.Coverage.ExtractedRecords += len(records)
		result.Coverage.Documents = append(result.Coverage.Documents, coverage)
		return nil
	})
	if err != nil {
		return StructuredResult{}, err
	}
	for id, doc := range documents {
		if !scanned[id] {
			result.Coverage.Documents = append(result.Coverage.Documents, DocumentCoverage{DocumentID: id, DocumentName: doc.Name, InitialRegCertNo: InitialRegCertNo(doc.Name), DatasetID: doc.DatasetID, InvalidValueFields: []string{}, Limitations: []string{"no_enabled_indexed_text"}})
		}
	}
	sort.Slice(result.Coverage.Documents, func(i, j int) bool {
		return result.Coverage.Documents[i].DocumentID < result.Coverage.Documents[j].DocumentID
	})
	for _, doc := range result.Coverage.Documents {
		if len(doc.Limitations) > 0 {
			result.Coverage.LimitedDocuments++
		}
	}
	if err := check(); err != nil {
		return StructuredResult{}, err
	}
	result.Coverage.ScanComplete = true
	result.Coverage.ExtractionComplete = result.Coverage.LimitedDocuments == 0
	result.Coverage.ElapsedMS = time.Since(started).Milliseconds()
	return result, nil
}
