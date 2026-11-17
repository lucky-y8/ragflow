import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { RelatedExcelSheet, StructuredSearchResult } from "./types";

const SheetPageSize = 20;

function SheetRows({ sheet }: { sheet: RelatedExcelSheet }) {
  const { t } = useTranslation("structuredSearch");
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(sheet.rows.length / SheetPageSize));
  const columns = Object.keys(sheet.rows[0] ?? {});
  const rows = sheet.rows.slice((page - 1) * SheetPageSize, page * SheetPageSize);
  function previousPage() {
    setPage((value) => Math.max(1, value - 1));
  }
  function nextPage() {
    setPage((value) => Math.min(pages, value + 1));
  }

  return (
    <details className="min-w-0 rounded border border-border-button p-3">
      <summary className="cursor-pointer break-all text-sm font-medium">
        {sheet.sheet_name} · {t("excelRows", { count: sheet.rows.length })}
      </summary>
      <div className="mt-3 max-w-full overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className="min-w-36 max-w-80 break-all border-b border-border-button p-2"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={(page - 1) * SheetPageSize + rowIndex}>
                {columns.map((column) => (
                  <td
                    key={column}
                    className="min-w-36 max-w-80 whitespace-pre-wrap break-all border-b border-border-button p-2 align-top"
                  >
                    {row[column]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={previousPage}>
            {t("previous")}
          </Button>
          <span>{t("page", { page, pages })}</span>
          <Button variant="outline" size="sm" disabled={page === pages} onClick={nextPage}>
            {t("next")}
          </Button>
        </div>
      )}
    </details>
  );
}

export function RelatedResults({ data }: { data: StructuredSearchResult }) {
  const { t } = useTranslation("structuredSearch");
  const relatedFiles = data.records.documents.flatMap(
    (document) => document.related_excel_files ?? [],
  );
  if (!relatedFiles.length && !data.related_excel_errors.length) return null;

  return (
    <section className="min-w-0 space-y-3">
      <h3 className="text-base font-medium">{t("relatedExcel")}</h3>
      <p className="text-sm text-text-secondary">{t("relatedExcelHint")}</p>
      {data.related_excel_errors.map((error, index) => (
        <p key={index} role="alert" className="break-all text-sm text-state-error">
          {error.document_name || error.pdf_document_id}: {t("relatedExcelError")}
        </p>
      ))}
      {relatedFiles.map((file) => (
        <details
          key={`${file.pdf_document_id}:${file.document_id}`}
          className="min-w-0 rounded border border-border-button p-3"
        >
          <summary className="cursor-pointer break-all font-medium">{file.document_name}</summary>
          <p className="my-2 break-all text-xs text-text-secondary">
            {t("sourcePDF")}: {file.pdf_document_id}
          </p>
          <div className="space-y-2">
            {file.sheets.map((sheet) => (
              <SheetRows key={sheet.sheet_name} sheet={sheet} />
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}
