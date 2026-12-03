import i18n from "@/locales/config";
import { LanguageAbbreviation } from "@/constants/common";

// Keep counting rules and coverage limitations explicit in both UI languages.
// 中英文界面都要明确说明计数口径和覆盖范围限制。
const Chinese = {
  title: "关键字检索",
  description: "在当前知识库的可用文本中，按多个完整关键词检索，可选择任一匹配或同一文件全部匹配。",
  keyword: "完整关键词",
  placeholder: "供应商名称\n财产描述",
  keywordRequired: "请输入 1–20 个关键词，每行一个，每个最长 256 个字符。",
  matchMode: "匹配方式",
  matchAny: "任一匹配",
  matchAll: "全部匹配（同一文件）",
  submitted: "本次查询：{{keywords}} · {{mode}}",
  perKeyword: "各关键词出现次数",
  countedPerKeyword: "各关键词计入汇总的次数",
  caseSensitive: "区分英文大小写",
  search: "搜索",
  searching: "正在检索全部可用切片…",
  hint: "每行一个关键词，最多 20 个；空格、逗号、星号和引号均按原文匹配。全部匹配要求同一文件的可用文本包含所有词，可分布在不同片段；结果仅返回含关键词的片段。不同关键词重叠命中时分别计数。",
  scope:
    "统计范围：当前知识库已保存且可用的解析文本。Excel 按 Sheet 和单元格位置去重；完整父段可补查子切片边界。不同单元格之间不拼接，缺少来源位置时按切片计数。",
  documents: "命中文件",
  chunks: "命中切片",
  occurrences: "关键词累计次数",
  characters: "累计命中字符",
  chunkResults: "命中片段",
  fileResults: "文件汇总",
  empty: "当前可确认的文本范围内，没有符合匹配方式的结果。",
  initial: "输入关键词，开始全量精确检索。",
  previous: "上一页",
  next: "下一页",
  page: "第 {{page}} / {{pages}} 页",
  filename: "文件名",
  fileId: "文件 ID",
  count: "片段内 {{count}} 次 · {{characters}} 个字符",
  counted: "计入汇总 {{count}} 次 · {{characters}} 个字符；重复来源只累计一次。",
  scanned: "已扫描 {{count}} 个可用切片。",
  adjusted: "已去除 {{duplicates}} 次重复来源命中，补查到 {{cross}} 次跨子切片命中。",
  coverage:
    "{{count}} 个已扫描文件的来源位置不完整；可能仍有跨片段漏检或重叠重复计数，汇总不能视为原文件唯一次数。",
  fileLimited: "此文件有位置限制",
  parent: "父段合并结果 · 命中 {{count}} 个子切片",
  sheet: "Sheet 序号 {{number}}",
  missing_source_boundaries: "普通切片缺少可靠的原文边界",
  incomplete_parent_coverage: "可用子切片未完整、唯一地覆盖父段",
  between_parent_boundaries: "已补查父段内部，父段之间的边界仍不确定",
  conflicting_cell_values: "同一单元格保存了不同文本，冲突位置未去重",
};

const English = {
  title: "Keyword search",
  description: "Search literal keywords, matching any term or all terms within the same file.",
  keyword: "Exact keyword",
  placeholder: "Supplier name\nProperty description",
  keywordRequired: "Enter 1–20 keywords, one per line, up to 256 characters each.",
  matchMode: "Match mode",
  matchAny: "Match any",
  matchAll: "Match all (same file)",
  submitted: "Current query: {{keywords}} · {{mode}}",
  perKeyword: "Occurrences per keyword",
  countedPerKeyword: "Occurrences per keyword added to totals",
  caseSensitive: "Case sensitive",
  search: "Search",
  searching: "Searching all available chunks…",
  hint: "One keyword per line, up to 20. Spaces, commas, stars and quotes are literal. Match all allows terms in different passages of the same file; only matching passages are returned. Overlapping different keywords are counted separately.",
  scope:
    "Counts cover stored, available parsed text. Excel cells are deduplicated by sheet and coordinates. Complete parent text enables matches across child boundaries. Separate cells are never joined; chunks without source positions are counted individually.",
  documents: "Matching files",
  chunks: "Matching chunks",
  occurrences: "Total occurrences",
  characters: "Matched characters",
  chunkResults: "Matching passages",
  fileResults: "Files",
  empty: "No results satisfy the selected match mode within the verifiable text.",
  initial: "Enter a keyword to search the entire dataset.",
  previous: "Previous",
  next: "Next",
  page: "Page {{page}} / {{pages}}",
  filename: "File name",
  fileId: "File ID",
  count: "{{count}} occurrences · {{characters}} characters in this passage",
  counted:
    "{{count}} occurrences · {{characters}} characters added to totals; repeated sources count once.",
  scanned: "Scanned {{count}} available chunks.",
  adjusted:
    "Removed {{duplicates}} duplicate source matches; found {{cross}} matches across child boundaries.",
  coverage:
    "{{count}} scanned files have incomplete source positions. Matches across boundaries may be missed and overlaps may still repeat; totals are not guaranteed unique original-file counts.",
  fileLimited: "Source position limits",
  parent: "Combined parent passage · {{count}} matching child chunks",
  sheet: "Sheet number {{number}}",
  missing_source_boundaries: "Chunks lack reliable original-text boundaries",
  incomplete_parent_coverage: "Available children do not uniquely cover the entire parent",
  between_parent_boundaries:
    "Parent interiors were searched; boundaries between parents remain unknown",
  conflicting_cell_values: "Conflicting texts at a cell position were not deduplicated",
};

i18n.addResourceBundle(LanguageAbbreviation.Zh, "keywordSearch", Chinese, true, true);
i18n.addResourceBundle(LanguageAbbreviation.En, "keywordSearch", English, true, true);

// English API messages are literal translation keys, including punctuation.
// 英文接口消息作为完整翻译键使用，标点不作为键路径分隔符。
const ErrorTranslations: Record<string, string> = {
  "Request must be a JSON object.": "请求必须是 JSON 对象",
  "dataset_ids must be a non-empty array of non-empty strings.": "dataset_ids 必须是非空字符串数组",
  "question must contain 1 to 256 characters.": "question 必须包含 1 至 256 个字符",
  "Provide either question or keywords, but not both.": "question 和 keywords 必须且只能填写一种",
  "Keywords must contain 1 to 20 strings.": "请输入 1–20 个关键词",
  "Each keyword must contain 1 to 256 characters.": "每个关键词必须包含 1–256 个字符",
  "match_mode must be any or all.": "匹配方式必须为任一匹配或全部匹配",
  "document_ids must be an array of non-empty strings.": "document_ids 必须是字符串数组",
  "page must be a positive integer and page_size must be an integer from 1 to 100.":
    "page 必须大于 0，page_size 必须为 1 至 100",
  "case_sensitive must be a boolean.": "case_sensitive 必须为布尔值",
  "Keyword search does not support metadata filters. Use document_ids to limit the scope.":
    "关键字检索暂不支持元数据过滤，请使用 document_ids 限定文件",
  "Index results are not grouped by document. Complete counts cannot be produced.":
    "索引未按文件连续返回，无法提供完整统计",
  "A document exceeds the indexed text limit. No partial results were returned.":
    "单个文件的索引文本过大，无法完成精确统计；未返回不完整结果",
  "A document exceeds the match count limit. No partial results were returned.":
    "单个文件的命中次数过多，无法完成精确统计；未返回不完整结果",
  "Keyword search was cancelled.": "检索请求已取消",
  "Keyword search timed out. Reduce the document scope and try again. No partial counts were returned.":
    "全量检索超时，请缩小文件范围后重试；未返回不完整统计",
  "The index query timed out or some shards are unavailable. Complete counts cannot be produced.":
    "索引查询超时或部分分片不可用，无法提供完整统计",
  "The index did not return a scroll cursor for complete traversal.": "索引未返回完整遍历游标",
  "Access to the requested dataset is denied.": "无权访问指定知识库",
  "A requested document is missing, disabled, or outside the selected datasets.":
    "指定文件不存在、已停用或不属于这些知识库",
  "Custom search requires the Elasticsearch storage engine.":
    "当前关键字检索支持 Elasticsearch 存储引擎",
  "A dataset index is unavailable. No partial results were returned.":
    "知识库索引不可用，本次未返回部分结果。",
  "Keyword search failed. Please try again.": "关键字检索失败，请重试。",
  "Keyword search request timed out. Please try a smaller document scope.":
    "关键字检索请求超时，请缩小文件范围后重试。",
  "Unable to reach the server. Please try again.": "无法连接服务器，请重试。",
};

i18n.addResourceBundle(
  LanguageAbbreviation.Zh,
  "keywordSearchErrors",
  ErrorTranslations,
  true,
  true,
);
i18n.addResourceBundle(
  LanguageAbbreviation.En,
  "keywordSearchErrors",
  Object.fromEntries(Object.keys(ErrorTranslations).map((message) => [message, message])),
  true,
  true,
);

// Resolve at render time so changing the UI language also updates visible errors.
// 渲染时读取当前语言，切换界面语言后已显示的报错也会更新。
export function translateSearchError(message: string): string {
  const key = Object.hasOwn(ErrorTranslations, message)
    ? message
    : "Keyword search failed. Please try again.";
  return i18n.t(key, {
    ns: "keywordSearchErrors",
    keySeparator: false,
    nsSeparator: false,
    defaultValue: key,
  });
}
