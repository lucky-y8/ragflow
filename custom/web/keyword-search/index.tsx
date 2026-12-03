import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sanitizeHtmlWithImagesAsText } from "@/utils/dom-util";
import { useState, type ChangeEvent, type FormEvent, type ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import type { KeywordSearchRequest } from "./types";
import { useKeywordSearch } from "./use-keyword-search";
import { translateSearchError } from "./translations";
import { SearchResultView } from "../search-result-view";
import { parseKeywordLines, validKeywords } from "../search-keywords";

const PageSize = 10;

function formatKeywordCounts(counts: Record<string, number>): string {
  return Object.entries(counts)
    .map(([keyword, count]) => `${keyword} × ${count}`)
    .join(" · ");
}

function KeywordSearchForm({ datasetId }: { datasetId: string }): ReactElement {
  const { t } = useTranslation("keywordSearch");
  const [keyword, setKeyword] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(true);
  const [matchMode, setMatchMode] = useState<"any" | "all">("any");
  const [invalidKeyword, setInvalidKeyword] = useState(false);
  const [request, setRequest] = useState<KeywordSearchRequest | null>(null);
  const [view, setView] = useState<"chunks" | "files">("chunks");
  const [filePage, setFilePage] = useState(1);
  const { data, isFetching, error, refetch } = useKeywordSearch(request);

  function handleKeywordChange(event: ChangeEvent<HTMLTextAreaElement>): void {
    setKeyword(event.target.value);
    setInvalidKeyword(false);
  }
  function handleMatchModeChange(value: string): void {
    if (value === "any" || value === "all") setMatchMode(value);
  }
  function handleCaseChange(event: ChangeEvent<HTMLInputElement>): void {
    setCaseSensitive(event.target.checked);
  }
  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (isFetching) return;
    const keywords = parseKeywordLines(keyword);
    const invalid = !validKeywords(keywords, 256);
    setInvalidKeyword(invalid);
    if (invalid) return;
    setFilePage(1);
    setView("chunks");
    const next: KeywordSearchRequest = {
      dataset_ids: [datasetId],
      keywords,
      match_mode: matchMode,
      case_sensitive: caseSensitive,
      page: 1,
      page_size: PageSize,
    };
    // Submitting the same keyword explicitly refreshes counts after file changes.
    // 再次提交相同关键词时主动刷新，确保文件变更后的统计重新计算。
    if (JSON.stringify(next) === JSON.stringify(request)) void refetch();
    else setRequest(next);
  }
  function showChunks(): void {
    setView("chunks");
  }
  function showFiles(): void {
    setView("files");
  }
  function previousPage(): void {
    if (view === "files") setFilePage((page) => Math.max(1, page - 1));
    else setRequest((value) => value && { ...value, page: Math.max(1, value.page - 1) });
  }
  function nextPage(): void {
    if (view === "files") setFilePage((page) => page + 1);
    else setRequest((value) => value && { ...value, page: value.page + 1 });
  }

  const stats = data?.keyword_stats;
  // File totals are paged locally; matching passages are paged by the backend.
  // 文件汇总在前端分页，命中片段由后端分页返回。
  const currentPage = view === "files" ? filePage : request?.page || 1;
  const total = view === "files" ? data?.doc_aggs.length || 0 : data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / PageSize));
  // Summary metrics cover the entire search scope, regardless of the current page.
  // 汇总指标覆盖本次全部检索范围，不随当前页改变。
  const metrics = stats
    ? [
        { label: t("documents"), value: stats.matched_documents },
        { label: t("chunks"), value: stats.matched_chunks },
        { label: t("occurrences"), value: stats.occurrences },
        { label: t("characters"), value: stats.matched_chars },
      ]
    : [];

  return (
    <Card className="h-full flex flex-col bg-transparent shadow-none">
      <CardHeader className="border-b border-border-button p-5">
        <CardTitle as="h1">{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 overflow-auto p-5 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-3">
          <label htmlFor="exact-keyword" className="block text-sm font-medium">
            {t("keyword")}
          </label>
          <div className="flex items-start gap-3">
            <Textarea
              id="exact-keyword"
              value={keyword}
              onChange={handleKeywordChange}
              rows={3}
              placeholder={t("placeholder")}
              className="flex-1 min-w-0"
              aria-invalid={invalidKeyword}
              aria-describedby={invalidKeyword ? "keyword-error keyword-hint" : "keyword-hint"}
            />
            <Button type="submit" disabled={!keyword.trim() || isFetching} loading={isFetching}>
              {t("search")}
            </Button>
          </div>
          {invalidKeyword && (
            <p id="keyword-error" role="alert" className="text-sm text-state-error">
              {t("keywordRequired")}
            </p>
          )}
          <div className="max-w-sm space-y-2">
            <label htmlFor="keyword-match-mode" className="text-sm">
              {t("matchMode")}
            </label>
            <Select value={matchMode} onValueChange={handleMatchModeChange}>
              <SelectTrigger id="keyword-match-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">{t("matchAny")}</SelectItem>
                <SelectItem value="all">{t("matchAll")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={caseSensitive} onChange={handleCaseChange} />
            {t("caseSensitive")}
          </label>
          <p id="keyword-hint" className="text-xs text-text-secondary">
            {t("hint")}
          </p>
        </form>
        <p className="rounded-md border border-border-button bg-bg-card p-3 text-xs text-text-secondary">
          {t("scope")}
        </p>
        {error && (
          <p role="alert" className="text-state-error">
            {translateSearchError(error.message)}
          </p>
        )}
        {isFetching && (
          <p role="status" className="text-text-secondary">
            {t("searching")}
          </p>
        )}
        {!isFetching && !error && !data && <p className="text-text-secondary">{t("initial")}</p>}
        {!isFetching && !error && data && (
          <SearchResultView data={data}>
            <p className="break-words text-sm text-text-secondary">
              {t("submitted", {
                keywords: (stats?.keywords || [stats?.keyword || ""]).join(" / "),
                mode: t(stats?.match_mode === "all" ? "matchAll" : "matchAny"),
              })}
            </p>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              {metrics.map((metric) => (
                <div key={metric.label} className="rounded-md border border-border-button p-4">
                  <div className="text-xs text-text-secondary">{metric.label}</div>
                  <div className="mt-1 text-2xl font-semibold tabular-nums">
                    {metric.value.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
            {stats?.keyword_counts && (
              <p className="break-all text-sm">
                {t("perKeyword")} · {formatKeywordCounts(stats.keyword_counts)}
              </p>
            )}
            <p className="text-xs text-text-secondary">
              {t("scanned", { count: stats?.scanned_chunks })}
            </p>
            <p className="text-xs text-text-secondary">
              {t("adjusted", {
                duplicates: stats?.deduplicated_occurrences,
                cross: stats?.cross_chunk_occurrences,
              })}
            </p>
            {!!stats?.limited_documents && (
              <div
                role="note"
                className="rounded-md border border-border-button p-3 text-sm text-text-secondary space-y-1"
              >
                <p>{t("coverage", { count: stats.limited_documents })}</p>
                {stats.limitations.map((reason) => (
                  <p key={reason}>{t(reason)}</p>
                ))}
              </div>
            )}
            <div className="flex gap-2" role="group" aria-label={t("title")}>
              <Button
                type="button"
                variant={view === "chunks" ? "secondary" : "ghost"}
                onClick={showChunks}
                aria-pressed={view === "chunks"}
              >
                {t("chunkResults")}
              </Button>
              <Button
                type="button"
                variant={view === "files" ? "secondary" : "ghost"}
                onClick={showFiles}
                aria-pressed={view === "files"}
              >
                {t("fileResults")}
              </Button>
            </div>
            {data.total === 0 && (
              <p className="text-text-secondary py-8 text-center">{t("empty")}</p>
            )}
            {view === "chunks" &&
              data.chunks.map((chunk) => (
                <article
                  key={chunk.id}
                  className="rounded-md border border-border-button p-4 space-y-3"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <h2 className="font-medium break-all">{chunk.document_keyword}</h2>
                    <span className="text-xs text-text-secondary">
                      {t("count", {
                        count: chunk.keyword_stats.occurrences,
                        characters: chunk.keyword_stats.matched_chars,
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {t("counted", {
                      count: chunk.counted_keyword_stats.occurrences,
                      characters: chunk.counted_keyword_stats.matched_chars,
                    })}
                  </p>
                  {chunk.keyword_stats.keyword_counts && (
                    <p className="break-all text-sm">
                      {t("perKeyword")} · {formatKeywordCounts(chunk.keyword_stats.keyword_counts)}
                    </p>
                  )}
                  {chunk.counted_keyword_stats.occurrences !== chunk.keyword_stats.occurrences &&
                    chunk.counted_keyword_stats.keyword_counts && (
                      <p className="break-all text-xs text-text-secondary">
                        {t("countedPerKeyword")} ·{" "}
                        {formatKeywordCounts(chunk.counted_keyword_stats.keyword_counts)}
                      </p>
                    )}
                  {chunk.match_type === "parent_text" && (
                    <p className="text-xs text-text-secondary">
                      {t("parent", { count: chunk.source_chunk_ids.length })}
                    </p>
                  )}
                  {chunk.match_type === "excel_cells" && (
                    <p className="text-xs text-text-secondary">
                      {t("sheet", { number: chunk.positions[0]?.[0] })}
                    </p>
                  )}
                  <div
                    className="whitespace-pre-wrap break-words [&_em]:text-accent-primary [&_em]:not-italic [&_em]:font-semibold"
                    dangerouslySetInnerHTML={{
                      // Sanitize highlighted HTML again before inserting it into the page.
                      // 将高亮 HTML 插入页面前，再做一次内容清理。
                      __html: sanitizeHtmlWithImagesAsText(chunk.highlight),
                    }}
                  />
                </article>
              ))}
            {view === "files" && data.doc_aggs.length > 0 && (
              <div className="overflow-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-text-secondary">
                    <tr>
                      <th className="p-3">{t("filename")}</th>
                      <th className="p-3">{t("chunks")}</th>
                      <th className="p-3">{t("occurrences")}</th>
                      <th className="p-3">{t("perKeyword")}</th>
                      <th className="p-3">{t("characters")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.doc_aggs
                      .slice((filePage - 1) * PageSize, filePage * PageSize)
                      .map((doc) => (
                        <tr key={doc.doc_id} className="border-t border-border-button">
                          <td className="p-3 break-all">
                            {doc.doc_name}
                            {doc.limitations.length > 0 && (
                              <p className="text-xs text-text-secondary">{t("fileLimited")}</p>
                            )}
                            <div className="text-xs text-text-secondary">
                              {t("fileId")}: {doc.doc_id}
                            </div>
                          </td>
                          <td className="p-3 tabular-nums">{doc.count}</td>
                          <td className="p-3 tabular-nums">{doc.occurrences}</td>
                          <td className="p-3 break-all">
                            {doc.keyword_counts && formatKeywordCounts(doc.keyword_counts)}
                          </td>
                          <td className="p-3 tabular-nums">{doc.matched_chars}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            {total > 0 && (
              <div className="flex justify-end items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={previousPage}
                  disabled={currentPage <= 1}
                >
                  {t("previous")}
                </Button>
                <span className="text-sm text-text-secondary">
                  {t("page", { page: currentPage, pages })}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={nextPage}
                  disabled={currentPage >= pages}
                >
                  {t("next")}
                </Button>
              </div>
            )}
          </SearchResultView>
        )}
      </CardContent>
    </Card>
  );
}

export default function KeywordSearch(): ReactElement {
  const { id } = useParams();
  return (
    <div className="min-w-0 min-h-0 pr-5 pb-5">
      <KeywordSearchForm key={id} datasetId={id!} />
    </div>
  );
}
