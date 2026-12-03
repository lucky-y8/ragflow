// Package search implements exhaustive queries over authorized, enabled index text.
package search

import (
	"context"
	"iter"
)

type Document struct {
	DatasetID string `json:"kb_id"`
	Name      string `json:"name"`
}
type Documents map[string]Document
type Hit struct {
	ID     string `json:"_id"`
	Source Source `json:"_source"`
}
type Source struct {
	DocumentID        string   `json:"doc_id"`
	DatasetID         string   `json:"kb_id"`
	Content           string   `json:"content_with_weight"`
	Available         *int     `json:"available_int"`
	Positions         [][]int  `json:"position_int"`
	ImportantKeywords []string `json:"important_kwd"`
	ImageID           string   `json:"img_id"`
	ParentID          string   `json:"mom_id"`
	ParentText        string   `json:"mom_with_weight"`
	Parent            string   `json:"mom"`
	KnowledgeGraph    string   `json:"knowledge_graph_kwd"`
	Compile           string   `json:"compile_kwd"`
}
type Request struct {
	DatasetIDs    []string `json:"dataset_ids"`
	DocumentIDs   []string `json:"document_ids"`
	Question      string   `json:"question"`
	Keywords      []string `json:"keywords"`
	MatchMode     string   `json:"match_mode"`
	FieldKeyword  *string  `json:"field_keyword"`
	FieldKeywords []string `json:"field_keywords"`
	Filters       []Filter `json:"filters"`
	Page          int      `json:"page"`
	PageSize      int      `json:"page_size"`
	CaseSensitive bool     `json:"case_sensitive"`
}
type Filter struct {
	Field     string `json:"field"`
	Operator  string `json:"operator"`
	Value     string `json:"value"`
	ValueType string `json:"value_type"`
}
type Counts struct {
	Occurrences   int            `json:"occurrences"`
	MatchedChars  int            `json:"matched_chars"`
	KeywordCounts map[string]int `json:"keyword_counts"`
}
type KeywordChunk struct {
	ID                    string   `json:"id"`
	DocumentID            string   `json:"document_id"`
	DocumentName          string   `json:"document_keyword"`
	InitialRegCertNo      string   `json:"initial_reg_cert_no"`
	DatasetID             string   `json:"dataset_id"`
	Content               string   `json:"content"`
	Highlight             string   `json:"highlight"`
	Positions             [][]int  `json:"positions"`
	ImportantKeywords     []string `json:"important_keywords"`
	ImageID               string   `json:"image_id"`
	Similarity            *float64 `json:"similarity"`
	VectorSimilarity      *float64 `json:"vector_similarity"`
	TermSimilarity        *float64 `json:"term_similarity"`
	Stats                 Counts   `json:"keyword_stats"`
	CountedStats          Counts   `json:"counted_keyword_stats"`
	SourceChunkIDs        []string `json:"source_chunk_ids"`
	MatchType             string   `json:"match_type"`
	CrossChunkOccurrences int      `json:"cross_chunk_occurrences"`
	MatchedKeywords       []string `json:"matched_keywords,omitempty"`
}
type DocumentCounts struct {
	Counts
	DocumentID       string   `json:"doc_id"`
	DocumentName     string   `json:"doc_name"`
	InitialRegCertNo string   `json:"initial_reg_cert_no"`
	DatasetID        string   `json:"dataset_id"`
	Count            int      `json:"count"`
	Limitations      []string `json:"limitations"`
}
type KeywordStatistics struct {
	Counts
	Keyword                 string   `json:"keyword,omitempty"`
	Keywords                []string `json:"keywords,omitempty"`
	MatchMode               string   `json:"match_mode,omitempty"`
	MatchedDocuments        int      `json:"matched_documents"`
	MatchedChunks           int      `json:"matched_chunks"`
	ScannedChunks           int      `json:"scanned_chunks"`
	Scope                   string   `json:"scope"`
	CountingUnit            string   `json:"counting_unit"`
	OverlapDeduplicated     bool     `json:"overlap_deduplicated"`
	Complete                bool     `json:"complete"`
	LimitedDocuments        int      `json:"limited_documents"`
	Limitations             []string `json:"limitations"`
	DeduplicatedOccurrences int      `json:"deduplicated_occurrences"`
	CrossChunkOccurrences   int      `json:"cross_chunk_occurrences"`
	ElapsedMS               int64    `json:"elapsed_ms"`
}
type KeywordResult struct {
	Total     int               `json:"total"`
	Page      int               `json:"page"`
	PageSize  int               `json:"page_size"`
	Chunks    []KeywordChunk    `json:"chunks"`
	Documents []DocumentCounts  `json:"doc_aggs"`
	Stats     KeywordStatistics `json:"keyword_stats"`
}
type Record struct {
	ID               string            `json:"id"`
	DocumentID       string            `json:"document_id"`
	DocumentName     string            `json:"document_name"`
	InitialRegCertNo string            `json:"initial_reg_cert_no"`
	DatasetID        string            `json:"dataset_id"`
	Fields           map[string]string `json:"fields"`
	MatchedFields    []string          `json:"matched_fields"`
	SourceType       string            `json:"source_type"`
	SourceChunkIDs   []string          `json:"source_chunk_ids"`
	Positions        [][]int           `json:"positions"`
	SheetIndex       *int              `json:"sheet_index"`
	RowNumber        *int              `json:"row_number"`
	TableIndex       *int              `json:"table_index"`
	BlockIndex       *int              `json:"block_index"`
	identity         string
	fieldOrder       []string
}
type DocumentCoverage struct {
	DocumentID          string   `json:"document_id"`
	DocumentName        string   `json:"document_name"`
	InitialRegCertNo    string   `json:"initial_reg_cert_no"`
	DatasetID           string   `json:"dataset_id"`
	ScannedChunks       int      `json:"scanned_chunks"`
	ExtractedRecords    int      `json:"extracted_records"`
	MatchedRecords      int      `json:"matched_records"`
	InvalidValueRecords int      `json:"invalid_value_records"`
	InvalidValueFields  []string `json:"invalid_value_fields"`
	Limitations         []string `json:"limitations"`
}
type Coverage struct {
	Scope              string             `json:"scope"`
	ScanComplete       bool               `json:"scan_complete"`
	ExtractionComplete bool               `json:"extraction_complete"`
	ScannedChunks      int                `json:"scanned_chunks"`
	ExtractedRecords   int                `json:"extracted_records"`
	MatchedDocuments   int                `json:"matched_documents"`
	LimitedDocuments   int                `json:"limited_documents"`
	Documents          []DocumentCoverage `json:"documents"`
	ElapsedMS          int64              `json:"elapsed_ms"`
}
type StructuredResult struct {
	Total    int      `json:"total"`
	Page     int      `json:"page"`
	PageSize int      `json:"page_size"`
	Records  []Record `json:"records"`
	Coverage Coverage `json:"coverage"`
}

// Walk is a lazy scan; consumers must stop on any error without returning partial results.
type Walk = iter.Seq2[Hit, error]
type checkProgress func() error

func checkContext(ctx context.Context) checkProgress { return ctx.Err }
