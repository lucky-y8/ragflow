export interface KeywordSearchRequest {
  dataset_ids: string[];
  keywords: string[];
  match_mode: "any" | "all";
  page: number;
  page_size: number;
  case_sensitive: boolean;
  document_ids?: string[];
}

// Character counts use Unicode code points rather than encoded byte length.
// 字符数量按 Unicode 码点统计，不按编码后的字节长度统计。
export interface KeywordCounts {
  occurrences: number;
  matched_chars: number;
  keyword_counts: Record<string, number>;
}

export interface KeywordChunk {
  id: string;
  document_id: string;
  document_keyword: string;
  initial_reg_cert_no: string;
  content: string;
  highlight: string;
  matched_keywords?: string[];
  // Matches visible in this passage before deduplicating repeated source positions.
  // 本片段中可见的命中次数，尚未扣除重复来源位置。
  keyword_stats: KeywordCounts;
  // Only new source occurrences contribute to file and global totals.
  // 只有尚未计入的来源命中才累加到文件和全局汇总。
  counted_keyword_stats: KeywordCounts;
  positions: number[][];
  // Original chunk IDs touched by matches, including combined parent results.
  // 命中涉及的原始切片 ID，合并父段结果也通过此字段追溯。
  source_chunk_ids: string[];
  match_type: "excel_cells" | "parent_text" | "chunk_text";
  cross_chunk_occurrences: number;
}

export interface KeywordDocument extends KeywordCounts {
  doc_id: string;
  doc_name: string;
  initial_reg_cert_no: string;
  count: number;
  limitations: string[];
}

export interface KeywordSearchResult {
  // Pagination counts displayed passages; one parent can cover several chunks.
  // 分页统计展示片段数，一个父段结果可能对应多个原始切片。
  total: number;
  page: number;
  page_size: number;
  chunks: KeywordChunk[];
  doc_aggs: KeywordDocument[];
  keyword_stats: KeywordCounts & {
    keyword?: string;
    keywords?: string[];
    match_mode?: "any" | "all";
    matched_documents: number;
    matched_chunks: number;
    scanned_chunks: number;
    elapsed_ms: number;
    // A complete scan does not imply complete original-file coverage.
    // 扫描完成不等于已经完整覆盖原文件。
    complete: boolean;
    // Includes scanned files with uncertain positions even when they have no hits.
    // 包括来源位置不确定的已扫描文件，即使这些文件没有命中。
    limited_documents: number;
    limitations: string[];
    deduplicated_occurrences: number;
    cross_chunk_occurrences: number;
  };
}
