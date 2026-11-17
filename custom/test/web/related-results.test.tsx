import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { fireEvent, render, screen } from "@testing-library/react";
import { RelatedResults } from "../../web/structured-search/related-results";
import type { StructuredSearchResult } from "../../web/structured-search/types";

const TestI18n = createInstance();
beforeAll(() =>
  TestI18n.init({
    lng: "en",
    initImmediate: false,
    resources: {
      en: { structuredSearch: { next: "next", previous: "previous", page: "{{page}}/{{pages}}" } },
    },
  }),
);
function mount(data: StructuredSearchResult) {
  return render(
    <I18nextProvider i18n={TestI18n}>
      <RelatedResults data={data} />
    </I18nextProvider>,
  );
}

function result(): StructuredSearchResult {
  return {
    total: 0,
    page: 1,
    page_size: 10,
    records: {
      documents: [
        {
          document_id: "pdf",
          document_name: "500_登记.pdf",
          initial_reg_cert_no: "500",
          dataset_id: "kb",
        },
      ],
    },
    coverage: {
      scope: "enabled_indexed_text",
      scan_complete: true,
      extraction_complete: true,
      scanned_chunks: 0,
      extracted_records: 0,
      matched_documents: 0,
      limited_documents: 0,
      documents: [
        {
          document_id: "pdf",
          document_name: "500_登记.pdf",
          initial_reg_cert_no: "500",
          dataset_id: "kb",
          scanned_chunks: 0,
          extracted_records: 0,
          matched_records: 0,
          invalid_value_records: 0,
          invalid_value_fields: [],
          limitations: [],
        },
      ],
      elapsed_ms: 0,
    },
    related_excel_errors: [],
  };
}

test("omits the section when no related data or errors exist", () => {
  const { container } = mount(result());
  expect(container).toBeEmptyDOMElement();
});

test("shows all sheets and pages locally without rendering stored HTML", () => {
  const data = result();
  data.records.documents[0].related_excel_files = [
    {
      pdf_document_id: "pdf",
      document_id: "excel",
      document_name: "500_清单.xlsx",
      initial_reg_cert_no: "500",
      sheets: [
        {
          sheet_name: "明细",
          rows: Array.from({ length: 21 }, (_, i) => ({
            编号: String(i),
            内容: i === 0 ? "<script>danger()</script>" : "",
          })),
        },
        { sheet_name: "备注", rows: [{ 备注: "另一个 Sheet" }] },
      ],
    },
  ];
  const { container } = mount(data);
  for (const element of container.querySelectorAll("details")) element.open = true;
  expect(screen.getByText("另一个 Sheet")).toBeInTheDocument();
  expect(screen.getByText("<script>danger()</script>")).toBeInTheDocument();
  expect(container.querySelector("script")).toBeNull();
  expect(screen.queryByText("20", { selector: "td" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "next" }));
  expect(screen.getByText("20", { selector: "td" })).toBeInTheDocument();
  expect(screen.getByText("2/2")).toBeInTheDocument();
});

test("reports a failed attachment while retaining successful workbooks", () => {
  const data = result();
  data.records.documents[0].related_excel_files = [
    {
      pdf_document_id: "pdf",
      document_id: "ok",
      document_name: "500_成功.xlsx",
      initial_reg_cert_no: "500",
      sheets: [{ sheet_name: "Sheet1", rows: [{ 编号: "001" }] }],
    },
  ];
  data.related_excel_errors = [
    {
      pdf_document_id: "pdf",
      document_id: "bad",
      initial_reg_cert_no: "500",
      document_name: "500_损坏.xls",
      code: "read_failed",
      message: "Unable to open XLS workbook.",
    },
  ];
  mount(data);
  expect(screen.getByText("500_成功.xlsx")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("500_损坏.xls");
});
