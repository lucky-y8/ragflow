import { Button } from "@/components/ui/button";
import { useState, type ReactElement } from "react";
import { useTranslation } from "react-i18next";
import type { DocumentCoverage, StructuredRecord, StructuredSearchResult } from "./types";

const CoveragePageSize = 10;

function CoverageDetails({ documents }: { documents: DocumentCoverage[] }): ReactElement | null {
  const { t } = useTranslation("structuredSearch");
  const [page, setPage] = useState(1);
  const limited = documents.filter((document) => document.limitations.length > 0);
  const pages = Math.ceil(limited.length / CoveragePageSize);
  function previous(): void {
    setPage((value) => Math.max(1, value - 1));
  }
  function next(): void {
    setPage((value) => Math.min(pages, value + 1));
  }
  if (!limited.length) return null;
  return (
    <details className="rounded-lg border border-border-button bg-bg-card p-4" role="note">
      <summary className="cursor-pointer text-sm font-medium">
        {t("coverageNotice", { count: limited.length })}
      </summary>
      <ul className="mt-3 space-y-3 text-sm">
        {limited.slice((page - 1) * CoveragePageSize, page * CoveragePageSize).map((document) => (
          <li key={document.document_id} className="space-y-1 border-t border-border-button pt-3">
            <p className="break-all font-medium">{document.document_name}</p>
            <p className="break-all text-xs text-text-secondary">
              {t("documentId")}: {document.document_id}
            </p>
            <ul className="list-inside list-disc text-text-secondary">
              {document.limitations.map((limitation) => (
                <li key={limitation}>
                  {t("limit_" + limitation, {
                    defaultValue: t("unknownLimitation"),
                  })}
                </li>
              ))}
            </ul>
            {document.invalid_value_records > 0 && (
              <p className="text-text-secondary">
                {t("invalidValues", {
                  count: document.invalid_value_records,
                  fields: document.invalid_value_fields.join(", "),
                })}
              </p>
            )}
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <nav
          className="mt-3 flex flex-wrap items-center justify-end gap-3"
          aria-label={t("limitations")}
        >
          <Button type="button" variant="outline" disabled={page <= 1} onClick={previous}>
            {t("previous")}
          </Button>
          <span className="text-sm">{t("page", { page, pages })}</span>
          <Button type="button" variant="outline" disabled={page >= pages} onClick={next}>
            {t("next")}
          </Button>
        </nav>
      )}
    </details>
  );
}

function RecordCard({ record }: { record: StructuredRecord }): ReactElement {
  const { t } = useTranslation("structuredSearch");
  const fields = Object.entries(record.fields);
  return (
    <article
      className="rounded-lg border border-border-button bg-bg-card p-4 space-y-3"
      data-record-id={record.id}
    >
      <header className="space-y-1">
        <h3 className="font-medium break-all">{record.document_name}</h3>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-secondary">
          <span>{t("source_" + record.source_type)}</span>
          {record.sheet_index !== null && <span>{t("sheet", { number: record.sheet_index })}</span>}
          {record.table_index !== null && <span>{t("table", { number: record.table_index })}</span>}
          {record.row_number !== null && <span>{t("row", { number: record.row_number })}</span>}
          {record.block_index !== null && <span>{t("block", { number: record.block_index })}</span>}
        </div>
      </header>
      {/* React text nodes keep untrusted field names and values out of HTML parsing. */}
      {/* 字段名与值以 React 文本节点渲染，不将原文当成 HTML 执行。 */}
      <dl className="max-h-80 overflow-auto divide-y divide-border-button">
        {fields.map(([field, value]) => (
          <div
            key={field}
            className="grid grid-cols-1 gap-1 py-2 md:grid-cols-[minmax(120px,1fr)_3fr] md:gap-4"
          >
            <dt className="break-words text-sm text-text-secondary">
              {field}
              <span className="ml-2 text-xs font-medium text-accent-primary">
                {t("matchedField")}
              </span>
            </dt>
            <dd className="whitespace-pre-wrap break-words text-sm">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <details className="text-xs text-text-secondary">
        <summary className="cursor-pointer">{t("sourceDetails")}</summary>
        <div className="mt-2 space-y-1 break-all">
          <p>
            {t("documentId")}: {record.document_id}
          </p>
          <p>
            {t("chunkIds")}: {record.source_chunk_ids.join(", ")}
          </p>
          {record.positions.length > 0 && (
            <p>
              {t("positions")}: {JSON.stringify(record.positions)}
            </p>
          )}
        </div>
      </details>
    </article>
  );
}

type Props = {
  data: StructuredSearchResult;
  pagingDisabled: boolean;
  onPreviousPage: () => void;
  onNextPage: () => void;
};

export function SearchResults({
  data,
  pagingDisabled,
  onPreviousPage,
  onNextPage,
}: Props): ReactElement {
  const { t } = useTranslation("structuredSearch");
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  const records = data.records.documents.filter(
    (document): document is StructuredRecord =>
      typeof document.id === "string" && !!document.fields,
  );
  const metrics = [
    { label: "matchedRecords", value: data.total },
    { label: "matchedDocuments", value: data.coverage.matched_documents },
    { label: "extractedRecords", value: data.coverage.extracted_records },
    { label: "scannedChunks", value: data.coverage.scanned_chunks },
  ];
  return (
    <section className="space-y-4" aria-label={t("results")}>
      <h2 className="font-medium">{t("results")}</h2>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-lg border border-border-button p-3">
            <p className="text-xs text-text-secondary">{t(metric.label)}</p>
            <p className="text-2xl font-semibold tabular-nums">{metric.value.toLocaleString()}</p>
          </div>
        ))}
      </div>
      <CoverageDetails documents={data.coverage.documents} />
      {!records.length && (
        <p className="py-6 text-center text-sm text-text-secondary">{t("empty")}</p>
      )}
      {records.map((record) => (
        <RecordCard key={record.id} record={record} />
      ))}
      {data.total > 0 && (
        <nav className="flex flex-wrap items-center justify-end gap-3" aria-label={t("results")}>
          <Button
            type="button"
            variant="outline"
            disabled={pagingDisabled || data.page <= 1}
            onClick={onPreviousPage}
          >
            {t("previous")}
          </Button>
          <span className="text-sm text-text-secondary">
            {t("page", { page: data.page, pages })}
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={pagingDisabled || data.page >= pages}
            onClick={onNextPage}
          >
            {t("next")}
          </Button>
        </nav>
      )}
    </section>
  );
}
