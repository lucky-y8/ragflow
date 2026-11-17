import { RelatedResults } from "./related-results";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useState, type ChangeEvent, type FormEvent, type ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { SearchResults } from "./results";
import { translateSearchError } from "./translations";
import type { StructuredSearchRequest } from "./types";
import { useStructuredSearch } from "./use-structured-search";
import { SearchResultView } from "../search-result-view";
import { parseKeywordLines, validKeywords } from "../search-keywords";

const PageSize = 10;

function StructuredSearchForm({ datasetId }: { datasetId: string }): ReactElement {
  const { t } = useTranslation("structuredSearch");
  const [keyword, setKeyword] = useState("转让财产描述\n质押财产描述\n财产描述");
  const [request, setRequest] = useState<StructuredSearchRequest | null>(null);
  const [invalidKeyword, setInvalidKeyword] = useState(false);
  const { data, isFetching, error, refetch } = useStructuredSearch(request);
  const dirty =
    request !== null &&
    JSON.stringify(parseKeywordLines(keyword)) !== JSON.stringify(request.field_keywords);

  function handleKeywordChange(event: ChangeEvent<HTMLTextAreaElement>): void {
    setKeyword(event.target.value);
    setInvalidKeyword(false);
  }
  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (isFetching) return;
    const fieldKeywords = parseKeywordLines(keyword);
    const invalid = !validKeywords(fieldKeywords, 128);
    setInvalidKeyword(invalid);
    if (invalid) return;
    const next: StructuredSearchRequest = {
      dataset_ids: [datasetId],
      field_keywords: fieldKeywords,
      page: 1,
      page_size: PageSize,
    };
    // Repeating the submitted keyword explicitly refreshes changed source data.
    // 再次提交相同关键词时主动刷新，读取原文数据的最新状态。
    if (JSON.stringify(request) === JSON.stringify(next)) void refetch();
    else setRequest(next);
  }
  function previousPage(): void {
    setRequest((current) => current && { ...current, page: Math.max(1, current.page - 1) });
  }
  function nextPage(): void {
    setRequest((current) => current && { ...current, page: current.page + 1 });
  }

  return (
    <Card className="h-full flex flex-col bg-transparent shadow-none">
      <CardHeader className="border-b border-border-button p-5">
        <CardTitle as="h1">{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 overflow-auto p-5 space-y-5">
        <form onSubmit={handleSubmit} noValidate>
          <fieldset disabled={isFetching} className="min-w-0 space-y-2">
            <label htmlFor="structured-field-keyword" className="text-sm font-medium">
              {t("keyword")}
            </label>
            <div className="flex items-start gap-3">
              <Textarea
                id="structured-field-keyword"
                value={keyword}
                rows={3}
                onChange={handleKeywordChange}
                placeholder={t("keywordPlaceholder")}
                aria-invalid={invalidKeyword}
                aria-describedby={
                  invalidKeyword
                    ? "structured-keyword-hint structured-keyword-error"
                    : "structured-keyword-hint"
                }
                className="min-w-0 flex-1"
              />
              <Button type="submit" disabled={isFetching} loading={isFetching} className="shrink-0">
                {t("search")}
              </Button>
            </div>
            <p id="structured-keyword-hint" className="text-xs text-text-secondary">
              {t("keywordHint")}
            </p>
          </fieldset>
          {invalidKeyword && (
            <p id="structured-keyword-error" role="alert" className="mt-3 text-sm text-state-error">
              {t("keywordRequired")}
            </p>
          )}
        </form>
        <div className="rounded-lg border border-border-button p-3 text-xs text-text-secondary space-y-1">
          <p>{t("scope")}</p>
          <p>{t("formatHint")}</p>
        </div>
        {dirty && request && (
          <p role="status" className="text-sm text-text-secondary">
            {t("dirty")}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-state-error">
            {translateSearchError(error.message)}
          </p>
        )}
        {isFetching && (
          <p role="status" className="text-sm text-text-secondary">
            {t("searching")}
          </p>
        )}
        {!request && <p className="text-sm text-text-secondary">{t("initial")}</p>}
        {!isFetching && !error && data && (
          <SearchResultView data={data}>
            <SearchResults
              key={JSON.stringify(request)}
              data={data}
              pagingDisabled={dirty}
              onPreviousPage={previousPage}
              onNextPage={nextPage}
            />
            <RelatedResults data={data} />
          </SearchResultView>
        )}
      </CardContent>
    </Card>
  );
}

export default function StructuredSearch(): ReactElement {
  const { id } = useParams();
  return (
    <div className="min-w-0 min-h-0 pr-5 pb-5">
      {id ? <StructuredSearchForm key={id} datasetId={id} /> : null}
    </div>
  );
}
