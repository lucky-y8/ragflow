import { LanguageAbbreviation } from "@/constants/common";
import i18n from "@/locales/config";

// Keep user-facing labels and errors translatable in both supported languages.
// 页面文字及错误提示均通过中英文语言包翻译。
const Chinese = {
  relatedExcel: "同编号 Excel 数据",
  relatedExcelHint:
    "包含本次查询全部命中 PDF 在同一知识库中的同编号 Excel。返回所有非空 Sheet；表格在页面内分页展示。",
  relatedExcelError: "此关联文件未能完整返回，请检查文件或缩小查询范围后重试。",
  sourcePDF: "关联 PDF ID",
  excelRows: "{{count}} 行",

  title: "结构化查询",
  description: "输入多个字段关键词，一次查看命中字段的值和文件来源。",
  keyword: "字段关键词",
  keywordPlaceholder: "供应商名称\n财产描述\n登记日期",
  keywordHint:
    "每行一个字段关键词，最多 20 个，每个最长 128 个字符。返回命中任一关键词的字段，同一记录不会重复返回；区分英文大小写。",
  keywordRequired: "请输入 1–20 个字段关键词，每行一个，每个最长 128 个字符。",
  search: "查询",
  initial: "每行输入一个字段关键词，点击“查询”。",
  searching: "正在扫描当前知识库并提取匹配记录…",
  scope:
    "仅查询已保存且启用的解析文本。支持带位置的 Excel 表格、完整简单表格和明确的“字段：值”文本块。",
  formatHint:
    "PDF 单列表单中的“字段名 值”须输入完整字段名。直接返回原文值，不调用大模型；复杂表格和自由叙述可能无法识别。",
  dirty: "关键词已修改。点击“查询”后更新结果。",
  results: "查询结果",
  matchedRecords: "命中记录",
  matchedDocuments: "命中文件",
  extractedRecords: "识别记录",
  scannedChunks: "扫描切片",
  empty: "在当前可识别的记录中没有找到匹配结果。",
  previous: "上一页",
  next: "下一页",
  page: "第 {{page}} / {{pages}} 页",
  sheet: "Sheet {{number}}",
  row: "第 {{number}} 行",
  table: "片段内表格 {{number}}",
  block: "片段内文本块 {{number}}",
  source_excel_row: "Excel 行",
  source_table_row: "表格行",
  source_key_value_block: "键值文本块",
  matchedField: "匹配字段",
  sourceDetails: "来源信息",
  documentId: "文件 ID",
  chunkIds: "切片 ID",
  positions: "保存的位置",
  limitations: "识别限制",
  coverageNotice:
    "{{count}} 个文件存在结构、位置或值格式限制。结果只统计可识别记录，可能存在漏检或重复。",
  unknownLimitation: "原文结构存在限制",
  invalidValues: "{{count}} 条记录的值格式无法识别；字段：{{fields}}",
  limit_missing_source_boundaries: "缺少可靠的原文边界，可能重复或跨切片漏检",
  limit_incomplete_parent_coverage: "可用子切片未完整覆盖父段",
  limit_between_parent_boundaries: "不同父段之间的连续边界不确定",
  limit_conflicting_cell_values: "同一单元格内容冲突，未提取 Excel 记录",
  limit_ambiguous_table: "表头、列数或合并单元格结构无法可靠识别",
  limit_ambiguous_key_value_block: "文本块中存在重复或不明确的字段",
  limit_unrecognized_text: "部分文本不是明确的键值记录",
  limit_unsupported_markup: "文本标记格式暂不支持",
  limit_missing_excel_coordinates: "Excel 缺少可靠的 Sheet 和行列坐标",
  limit_no_enabled_indexed_text: "没有已启用的索引文本",
  limit_unparseable_typed_values: "部分金额或日期格式无法识别",
  errorDenied: "没有访问所选知识库或文件的权限。",
  errorIndex: "知识库索引不可用，本次未返回部分结果。",
  errorEngine: "当前结构化查询需要 Elasticsearch 存储引擎。",
  errorTimeout: "查询超时，请缩小文件范围后重试。",
  errorCapacity: "文件超过查询容量限制，本次未返回部分结果。",
  errorScan: "索引扫描未完整完成，请稍后重试。",
  errorInvalid: "查询参数无效，请检查字段关键词。",
  errorNetwork: "无法连接服务器，请稍后重试。",
  errorCancelled: "查询已取消。",
  errorFailed: "结构化查询失败，请稍后重试。",
};

const English: Record<keyof typeof Chinese, string> = {
  relatedExcel: "Related Excel data",
  relatedExcelHint:
    "All nonempty sheets from same-prefix workbooks in the same dataset as each matched PDF. Tables are paged locally for display.",
  relatedExcelError:
    "This related file could not be returned in full. Check the file or narrow the query and try again.",
  sourcePDF: "Related PDF ID",
  excelRows: "{{count}} rows",

  title: "Structured search",
  description: "Look up multiple field keywords and return matching values and source files.",
  keyword: "Field keyword",
  keywordPlaceholder: "Supplier name\nProperty description\nRegistration date",
  keywordHint:
    "One field keyword per line, up to 20, with 128 characters each. Return fields matching any keyword without duplicating records. Case sensitive.",
  keywordRequired: "Enter 1–20 field keywords, one per line, up to 128 characters each.",
  search: "Search",
  initial: "Enter one field keyword per line, then select Search.",
  searching: "Scanning this dataset and extracting matching records…",
  scope:
    "Only stored, enabled parsed text is searched. Supports positioned Excel tables, complete simple tables, and explicit field: value blocks.",
  formatHint:
    "Single-column PDF forms with field name and value in one cell require the full field name. Returns source values without a language model; complex tables and narrative text may not be recognized.",
  dirty: "Keyword changed. Search again to update the results.",
  results: "Search results",
  matchedRecords: "Matching records",
  matchedDocuments: "Matching files",
  extractedRecords: "Recognized records",
  scannedChunks: "Scanned chunks",
  empty: "No matching records were found within the recognized structure.",
  previous: "Previous",
  next: "Next",
  page: "Page {{page}} / {{pages}}",
  sheet: "Sheet {{number}}",
  row: "Row {{number}}",
  table: "Table {{number}} within passage",
  block: "Block {{number}} within passage",
  source_excel_row: "Excel row",
  source_table_row: "Table row",
  source_key_value_block: "Key/value block",
  matchedField: "Matching field",
  sourceDetails: "Source details",
  documentId: "File ID",
  chunkIds: "Chunk IDs",
  positions: "Stored positions",
  limitations: "Recognition limits",
  coverageNotice:
    "{{count}} files have structural, location, or value-format limits. Counts cover recognized records only; matches may be missed or repeated.",
  unknownLimitation: "Source structure has limitations",
  invalidValues: "{{count}} records have unrecognized values; fields: {{fields}}",
  limit_missing_source_boundaries:
    "Original boundaries are missing; duplicates or missed cross-chunk matches are possible",
  limit_incomplete_parent_coverage: "Available children do not cover the entire parent",
  limit_between_parent_boundaries: "Continuity between parent passages is unknown",
  limit_conflicting_cell_values: "Conflicting cell values prevented Excel record extraction",
  limit_ambiguous_table: "Headers, columns, or merged cells cannot be reliably recognized",
  limit_ambiguous_key_value_block: "The block has duplicate or ambiguous fields",
  limit_unrecognized_text: "Some text does not form explicit key/value records",
  limit_unsupported_markup: "The text markup is not supported",
  limit_missing_excel_coordinates: "Excel sheet and cell coordinates are unavailable",
  limit_no_enabled_indexed_text: "No enabled indexed text is available",
  limit_unparseable_typed_values: "Some amounts or dates cannot be parsed",
  errorDenied: "Access to the selected dataset or file is denied.",
  errorIndex: "A dataset index is unavailable. No partial results were returned.",
  errorEngine: "Structured search requires the Elasticsearch storage engine.",
  errorTimeout: "The query timed out. Try a smaller document scope.",
  errorCapacity: "A file exceeds the query capacity. No partial results were returned.",
  errorScan: "The index scan did not finish completely. Please try again.",
  errorInvalid: "Invalid query. Check the field keyword.",
  errorNetwork: "Unable to reach the server. Please try again.",
  errorCancelled: "The query was cancelled.",
  errorFailed: "Structured search failed. Please try again.",
};

i18n.addResourceBundle(LanguageAbbreviation.Zh, "structuredSearch", Chinese, true, true);
i18n.addResourceBundle(LanguageAbbreviation.En, "structuredSearch", English, true, true);

const Errors: Record<string, keyof typeof Chinese> = {
  "Permission denied": "errorDenied",
  "Resource not found": "errorDenied",
  "Authentication required": "errorDenied",
  "Custom search currently requires Elasticsearch.": "errorEngine",
  "Search timed out. Reduce the document scope and try again. No partial results were returned.":
    "errorTimeout",
  "Search was cancelled. No partial results were returned.": "errorCancelled",
  "Unable to read Elasticsearch. No partial results were returned.": "errorScan",
  "Missing Elasticsearch hits. Complete counts cannot be produced.": "errorScan",
  "Invalid or oversized Elasticsearch response. No partial results were returned.": "errorCapacity",

  "field_keyword must contain 1 to 128 characters.": "keywordRequired",
  "Provide exactly one of field_keyword, field_keywords, or filters.": "errorInvalid",
  "Keywords must contain 1 to 20 strings.": "keywordRequired",
  "Each keyword must contain 1 to 128 characters.": "keywordRequired",
  "Access to the requested dataset is denied.": "errorDenied",
  "A requested document is missing, disabled, or outside the selected datasets.": "errorDenied",
  "A dataset index is unavailable. No partial results were returned.": "errorIndex",
  "Custom search requires the Elasticsearch storage engine.": "errorEngine",
  "Structured search timed out. Reduce the document scope and try again. No partial results were returned.":
    "errorTimeout",
  "Structured search request timed out. Please try a smaller document scope.": "errorTimeout",
  "A document exceeds the indexed text limit. No partial results were returned.": "errorCapacity",
  "A document exceeds the structured record limit. No partial results were returned.":
    "errorCapacity",
  "Index results are not grouped by document. Complete counts cannot be produced.": "errorScan",
  "The index query timed out or some shards are unavailable. Complete counts cannot be produced.":
    "errorScan",
  "The index did not return a scroll cursor for complete traversal.": "errorScan",
  "A filter value is invalid for its value_type. Use a plain decimal or a valid supported calendar date.":
    "errorInvalid",
  "Structured search was cancelled.": "errorCancelled",
  "Unable to reach the server. Please try again.": "errorNetwork",
  "Structured search failed. Please try again.": "errorFailed",
};

export function translateSearchError(message: string): string {
  return i18n.t(Errors[message] ?? "errorFailed", { ns: "structuredSearch" });
}
