import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { fireEvent, render, screen } from "@testing-library/react";
import { SearchResults } from "../../web/structured-search/results";
import type { StructuredSearchResult } from "../../web/structured-search/types";

const TestI18n = createInstance();
beforeAll(() =>
  TestI18n.init({
    lng: "en",
    initImmediate: false,
    resources: {
      en: {
        structuredSearch: {
          next: "next",
          previous: "previous",
          empty: "No records",
          page: "{{page}}/{{pages}}",
        },
      },
    },
  }),
);

function result(): StructuredSearchResult {
  return {
    total: 2,
    page: 1,
    page_size: 1,
    related_excel_errors: [],
    records: {
      documents: [
        {
          id: "record",
          document_id: "pdf",
          document_name: "001_登记.pdf",
          initial_reg_cert_no: "001",
          dataset_id: "kb",
          fields: { 财产描述: "<script>完整原文</script>" },
          matched_fields: ["财产描述"],
          source_type: "key_value_block",
          source_chunk_ids: ["chunk"],
          positions: [],
          sheet_index: null,
          row_number: null,
          table_index: null,
          block_index: 1,
        },
      ],
    },
    coverage: {
      scope: "enabled_indexed_text",
      scan_complete: true,
      extraction_complete: true,
      scanned_chunks: 2,
      extracted_records: 2,
      matched_documents: 1,
      limited_documents: 0,
      elapsed_ms: 0,
      documents: [
        {
          document_id: "pdf",
          document_name: "001_登记.pdf",
          initial_reg_cert_no: "001",
          dataset_id: "kb",
          scanned_chunks: 2,
          extracted_records: 2,
          matched_records: 2,
          invalid_value_records: 0,
          invalid_value_fields: [],
          limitations: [],
        },
      ],
    },
  };
}

test("renders records.documents fields and preserves global pagination", () => {
  const next = jest.fn();
  const { container } = render(
    <I18nextProvider i18n={TestI18n}>
      <SearchResults
        data={result()}
        pagingDisabled={false}
        onNextPage={next}
        onPreviousPage={jest.fn()}
      />
    </I18nextProvider>,
  );
  expect(screen.getByText("001_登记.pdf")).toBeVisible();
  expect(screen.getByText("<script>完整原文</script>")).toBeVisible();
  expect(container.querySelector("script")).toBeNull();
  expect(screen.getByText("1/2")).toBeVisible();
  expect(screen.getByRole("button", { name: "previous" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "next" }));
  expect(next).toHaveBeenCalledTimes(1);
});

test.each([false, true])("handles empty or attachment-only documents: %s", (withAttachment) => {
  const data = result();
  data.records.documents = withAttachment
    ? [
        {
          document_id: "off-page",
          document_name: "002_登记.pdf",
          initial_reg_cert_no: "002",
          dataset_id: "kb",
          related_excel_files: [
            {
              pdf_document_id: "off-page",
              document_id: "excel",
              document_name: "002_清单.xlsx",
              initial_reg_cert_no: "002",
              sheets: [{ sheet_name: "Sheet1", rows: [{ 编号: "001" }] }],
            },
          ],
        },
      ]
    : [];
  data.total = 0;
  render(
    <I18nextProvider i18n={TestI18n}>
      <SearchResults
        data={data}
        pagingDisabled={false}
        onNextPage={jest.fn()}
        onPreviousPage={jest.fn()}
      />
    </I18nextProvider>,
  );
  expect(screen.getByText("No records")).toBeVisible();
  expect(screen.queryByText("002_登记.pdf")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "next" })).not.toBeInTheDocument();
});
