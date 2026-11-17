// Look up all fields matching any of the requested literal keywords.
export type StructuredSearchRequest = {
  dataset_ids: string[];
  field_keywords: string[];
  page: number;
  page_size: number;
};
export type StructuredRecord = {
  id: string;
  document_id: string;
  document_name: string;
  initial_reg_cert_no: string;
  dataset_id: string;
  fields: Record<string, string>;
  matched_fields: string[];
  source_type: "excel_row" | "table_row" | "key_value_block";
  source_chunk_ids: string[];
  positions: number[][];
  sheet_index: number | null;
  row_number: number | null;
  table_index: number | null;
  block_index: number | null;
};
export type DocumentCoverage = {
  document_id: string;
  document_name: string;
  initial_reg_cert_no: string;
  dataset_id: string;
  scanned_chunks: number;
  extracted_records: number;
  matched_records: number;
  invalid_value_records: number;
  invalid_value_fields: string[];
  limitations: string[];
};
export type StructuredDocument = Partial<StructuredRecord> &
  Pick<StructuredRecord, "document_id" | "document_name" | "initial_reg_cert_no" | "dataset_id"> & {
    related_excel_files?: RelatedExcelFile[];
  };
export type RelatedExcelSheet = { sheet_name: string; rows: Record<string, string>[] };
export type RelatedExcelFile = {
  pdf_document_id: string;
  document_id: string;
  document_name: string;
  initial_reg_cert_no: string;
  sheets: RelatedExcelSheet[];
};
export type RelatedExcelError = {
  pdf_document_id: string;
  initial_reg_cert_no: string;
  document_id?: string;
  document_name?: string;
  code: string;
  message: string;
};
export type StructuredSearchResult = {
  related_excel_errors: RelatedExcelError[];
  total: number;
  page: number;
  page_size: number;
  records: { documents: StructuredDocument[] };
  coverage: {
    scope: "enabled_indexed_text";
    scan_complete: boolean;
    extraction_complete: boolean;
    scanned_chunks: number;
    extracted_records: number;
    matched_documents: number;
    limited_documents: number;
    documents: DocumentCoverage[];
    elapsed_ms: number;
  };
};
