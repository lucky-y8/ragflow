import { fireEvent, render, screen, within } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import i18n from "@/locales/config";
import { SearchResultView } from "../../web/search-result-view";

jest.mock("@/hooks/common-hooks", () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

beforeAll(() => i18n.changeLanguage("en"));

function view(data: unknown) {
  return (
    <TooltipProvider>
      <SearchResultView data={data}>
        <p>Rendered results</p>
      </SearchResultView>
    </TooltipProvider>
  );
}

test("allows individual folding and repeatable expand/collapse all, including large arrays", () => {
  const data = {
    record: { description: "complete description" },
    rows: Array.from({ length: 101 }, (_, index) => ({ value: `row-value-${index}` })),
  };
  render(view(data));
  expect(screen.getByText("Rendered results")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "JSON data" }));
  expect(screen.queryByText(/complete description/)).not.toBeInTheDocument();
  const record = screen.getByText("record").parentElement!;
  fireEvent.click(within(record).getByRole("button", { name: "..." }));
  expect(screen.getByText(/complete description/)).toBeVisible();
  fireEvent.click(record.querySelector(".jv-size-chevron")!);
  expect(screen.queryByText(/complete description/)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
  expect(screen.getByText(/complete description/)).toBeVisible();
  expect(screen.getByText(/row-value-100/)).toBeVisible();
  fireEvent.click(screen.getByText("record").parentElement!.querySelector(".jv-size-chevron")!);
  fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
  expect(screen.getByText(/complete description/)).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
  expect(screen.queryByText("record")).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("region", { name: "JSON data" })).getByRole("button"));
  expect(screen.getByText("record")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
  expect(screen.queryByText("record")).not.toBeInTheDocument();
  expect(data.record.description).toBe("complete description");
});

test("copies the complete JSON while collapsed and preserves special values", () => {
  const data = {
    records: [{ id: "00123", empty: null, enabled: false, html: "<script>text</script>" }],
  };
  let copied = "";
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: jest.fn(() => {
      copied = window.getSelection()?.toString() ?? "";
      return true;
    }),
  });
  render(view(data));
  fireEvent.click(screen.getByRole("button", { name: "JSON data" }));
  fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
  fireEvent.click(screen.getByRole("button", { name: "Copy JSON" }));
  expect(copied).toBe(JSON.stringify(data, null, 2));
  expect(JSON.parse(copied)).toEqual(data);
  delete (document as Partial<Document>).execCommand;
});

test("shows updated response data and safely renders text without editing controls", () => {
  const { rerender, container } = render(view({ record: { value: "old response" } }));
  fireEvent.click(screen.getByRole("button", { name: "JSON data" }));
  fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
  rerender(view({ record: { value: "<script>new response</script>" } }));
  expect(screen.queryByText(/old response/)).not.toBeInTheDocument();
  expect(screen.getByText(/<script>new response<\/script>/)).toBeVisible();
  expect(container.querySelector("script")).toBeNull();
  expect(container.querySelector(".json-view--edit")).toBeNull();
});
