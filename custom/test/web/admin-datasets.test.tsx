import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminDatasetsPage from "@custom/admin-datasets";
import { DatasetService } from "@custom/admin-datasets/service";
type Dataset = import("@custom/admin-datasets/service").Dataset;

jest.mock("@/locales/config", () => {
  const i18n = require("i18next").createInstance();
  i18n
    .use(require("react-i18next").initReactI18next)
    .init({ lng: "en", fallbackLng: "en", initImmediate: false, resources: {} });
  return { __esModule: true, default: i18n };
});
jest.mock("@/components/spotlight", () => ({ __esModule: true, default: () => null }));
jest.mock("@custom/admin-datasets/service", () => ({
  DatasetService: {
    list: jest.fn(),
    filterOptions: jest.fn(),
    workspaces: jest.fn(),
    detail: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  },
}));
const Alice: Dataset = {
  id: "a".repeat(32),
  name: "Alice documents",
  description: "First dataset",
  tenant_id: "alice-space",
  workspace_name: "采购空间",
  owner_user_id: "alice",
  owner_email: "alice@example.test",
  created_by: "alice",
  creator_email: "alice@example.test",
  document_count: 2,
  chunk_count: 5,
  parser_id: "general",
  permission: "me",
  create_time: 1,
};
const Bob: Dataset = {
  ...Alice,
  id: "b".repeat(32),
  name: "Bob documents",
  tenant_id: "bob-space",
  owner_user_id: "bob",
  owner_email: "bob@example.test",
  creator_email: "bob@example.test",
};
function mount(): void {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AdminDatasetsPage />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(DatasetService.filterOptions).mockImplementation(async (kind, _keywords, page) => ({
    options: [
      {
        value: kind === "dataset" ? Alice.id : kind === "user" ? "bob" : Bob.tenant_id,
        label: kind === "dataset" ? Alice.name : kind === "user" ? "Bob" : "Bob workspace",
        description: "Selected option",
      },
    ],
    total: 1,
    page,
    page_size: 20,
  }));
  jest
    .mocked(DatasetService.list)
    .mockResolvedValue({ datasets: [Alice, Bob], total: 2, page: 1, page_size: 20 });
  jest.mocked(DatasetService.workspaces).mockResolvedValue({
    workspaces: [
      {
        id: Bob.tenant_id,
        name: "Bob workspace",
        owner_email: Bob.owner_email,
        owner_user_id: "bob",
      },
    ],
    total: 1,
  });
  jest.mocked(DatasetService.detail).mockResolvedValue({
    ...Alice,
    embedding_model: "OpenAI/instance/embedding/text-embedding-3-small",
    pipeline_id: "existing-pipeline",
    parse_type: 2,
  });
  jest.mocked(DatasetService.create).mockResolvedValue(Alice);
  jest.mocked(DatasetService.update).mockResolvedValue(Alice);
  jest.mocked(DatasetService.remove).mockResolvedValue(undefined);
});
// jsdom lacks the layout APIs used by cmdk and Radix.
// jsdom 不提供 cmdk 和 Radix 使用的布局 API。
beforeAll(() => {
  global.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  Element.prototype.scrollIntoView = () => {};
});
test.each([
  ["Dataset name", "dataset"],
  ["User email or name", "user"],
  ["Workspace ID", "workspace"],
])("%s keeps focus while typing and refreshing remote choices", async (label, kind) => {
  const user = userEvent.setup();
  mount();
  const input = screen.getByRole("combobox", { name: label, exact: true });
  await user.click(input);
  await screen.findByRole("option");
  expect(input).toHaveFocus();
  for (const character of ["a", "b", "c"]) {
    await user.keyboard(character);
    const keyword = character === "a" ? "a" : character === "b" ? "ab" : "abc";
    await waitFor(() =>
      expect(DatasetService.filterOptions).toHaveBeenLastCalledWith(
        kind,
        keyword,
        1,
        expect.any(AbortSignal),
      ),
    );
    await screen.findByRole("option");
    expect(input).toHaveFocus();
    expect(input).toHaveValue(keyword);
  }
});
test("lazy dropdowns select IDs for name, user and workspace filters and reset", async () => {
  mount();
  await screen.findByText(Alice.owner_email);
  expect(DatasetService.filterOptions).not.toHaveBeenCalled();
  for (const [label, kind, keyword, name] of [
    ["Dataset name", "dataset", "采购", Alice.name],
    ["User email or name", "user", "bob", "Bob"],
    ["Workspace ID", "workspace", "space", "Bob workspace"],
  ]) {
    fireEvent.click(screen.getByRole("combobox", { name: label, exact: true }));
    const select = screen.getByRole("combobox", { name: label, exact: true });
    expect(select.tagName).toBe("INPUT");
    fireEvent.change(select, { target: { value: keyword } });
    await waitFor(() =>
      expect(DatasetService.filterOptions).toHaveBeenCalledWith(
        kind,
        keyword,
        1,
        expect.any(AbortSignal),
      ),
    );
    fireEvent.click(await screen.findByRole("option", { name: new RegExp(name) }));
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: label, exact: true })).toHaveFocus(),
    );
    expect(select).toHaveValue(name);
    expect(select).toHaveAttribute("aria-expanded", "false");
  }
  fireEvent.click(screen.getByRole("button", { name: "Search", exact: true }));
  await waitFor(() =>
    expect(DatasetService.list).toHaveBeenLastCalledWith({
      dataset_id: Alice.id,
      user_id: "bob",
      tenant_id: Bob.tenant_id,
      page: 1,
      page_size: 20,
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Clear Dataset name" }));
  fireEvent.click(screen.getByRole("button", { name: "Search", exact: true }));
  await waitFor(() =>
    expect(DatasetService.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ dataset_id: "", user_id: "bob" }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  await waitFor(() =>
    expect(DatasetService.list).toHaveBeenLastCalledWith({
      dataset_id: "",
      user_id: "",
      tenant_id: "",
      page: 1,
      page_size: 20,
    }),
  );
  expect(screen.queryByRole("button", { name: /Clear / })).not.toBeInTheDocument();
});
test("requires a workspace and creates a dataset for its selected owner", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "New dataset" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Dataset name"), { target: { value: "采购计划" } });
  fireEvent.click(dialog.getByRole("button", { name: "Save" }));
  expect(DatasetService.create).not.toHaveBeenCalled();
  fireEvent.click(await dialog.findByRole("radio", { name: /Bob workspace/ }));
  fireEvent.click(dialog.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(DatasetService.create).toHaveBeenCalledWith("bob-space", {
      name: "采购计划",
      description: "",
      permission: "me",
      parse_type: 1,
      parser_id: "general",
    }),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});
test("editing basic fields preserves existing pipeline and parser configuration", async () => {
  mount();
  await screen.findByText(Alice.owner_email);
  fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
  const dialog = within(await screen.findByRole("dialog"));
  const name = await dialog.findByDisplayValue(Alice.name);
  fireEvent.change(name, { target: { value: "Updated" } });
  expect(dialog.queryByLabelText("Parser")).not.toBeInTheDocument();
  fireEvent.click(dialog.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(DatasetService.update).toHaveBeenCalledWith(Alice.id, {
      name: "Updated",
      description: Alice.description,
      permission: "me",
    }),
  );
});
test("deletion requires confirmation and retains the selected dataset on failure", async () => {
  mount();
  await screen.findByText(Alice.owner_email);
  fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[1]);
  expect(DatasetService.remove).not.toHaveBeenCalled();
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByText(/Bob documents/)).toBeInTheDocument();
  jest.mocked(DatasetService.remove).mockRejectedValueOnce(new Error("storage unavailable"));
  fireEvent.click(dialog.getByRole("button", { name: "Delete dataset" }));
  await waitFor(() => expect(jest.mocked(DatasetService.remove).mock.calls[0][0]).toEqual(Bob));
  await waitFor(() =>
    expect(dialog.getByRole("button", { name: "Delete dataset" })).not.toBeDisabled(),
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(dialog.getByRole("button", { name: "Delete dataset" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(DatasetService.list).toHaveBeenCalledTimes(2);
});
test("reads the selected dataset detail and reports lookup failures", async () => {
  mount();
  await screen.findByText(Alice.owner_email);
  jest.mocked(DatasetService.detail).mockRejectedValueOnce(new Error("not found"));
  fireEvent.click(screen.getAllByRole("button", { name: "View" })[1]);
  const dialog = within(await screen.findByRole("dialog"));
  expect(await dialog.findByRole("alert")).toBeInTheDocument();
  expect(DatasetService.detail).toHaveBeenCalledWith(Bob.id);
});

test("loads another option page, retries failures and keeps already loaded choices", async () => {
  let failures = 0;
  jest.mocked(DatasetService.filterOptions).mockImplementation(async (_kind, _keywords, page) => {
    if (page === 2 && failures++ === 0) throw new Error("temporary network error");
    return {
      options: [
        { value: `workspace-${page}`, label: "Same name", description: `Space ID ${page}` },
      ],
      total: 2,
      page,
      page_size: 1,
    };
  });
  mount();
  fireEvent.click(screen.getByRole("combobox", { name: "Workspace ID", exact: true }));
  expect(await screen.findByRole("option", { name: /Space ID 1/ })).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("option", { name: /Space ID 1/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  fireEvent.click(await screen.findByRole("option", { name: /Space ID 2/ }));
  fireEvent.click(screen.getByRole("button", { name: "Search", exact: true }));
  await waitFor(() =>
    expect(DatasetService.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenant_id: "workspace-2" }),
    ),
  );
});

test("inline select supports arrows, Enter and Escape without submitting the filter form", async () => {
  jest.mocked(DatasetService.filterOptions).mockResolvedValue({
    options: [
      { value: "first", label: "First workspace", description: "First ID" },
      { value: "second", label: "Second workspace", description: "Second ID" },
    ],
    total: 2,
    page: 1,
    page_size: 20,
  });
  mount();
  await screen.findByText(Alice.owner_email);
  const input = screen.getByRole("combobox", { name: "Workspace ID", exact: true });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  await waitFor(() =>
    expect(screen.getByRole("option", { name: /First workspace/ })).toHaveAttribute(
      "aria-selected",
      "true",
    ),
  );
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(screen.getByRole("option", { name: /Second workspace/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input).toHaveValue("Second workspace");
  expect(input).toHaveAttribute("aria-expanded", "false");
  expect(DatasetService.list).toHaveBeenCalledTimes(1);

  fireEvent.click(input);
  fireEvent.change(input, { target: { value: "discard this search" } });
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input).toHaveValue("Second workspace");
  expect(input).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(screen.getByRole("button", { name: "Search", exact: true }));
  await waitFor(() =>
    expect(DatasetService.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenant_id: "second" }),
    ),
  );
});

test("new searches cancel older requests and do not mix options or pages", async () => {
  type OptionPage = import("@custom/admin-datasets/service").FilterOptionsPage;
  let resolveOld: ((value: OptionPage) => void) | undefined;
  let oldSignal: AbortSignal | undefined;
  jest
    .mocked(DatasetService.filterOptions)
    .mockImplementation(async (_kind, keywords, page, signal) => {
      if (keywords === "old") {
        oldSignal = signal;
        return new Promise<OptionPage>((resolve) => {
          resolveOld = resolve;
        });
      }
      return {
        options:
          keywords === "new"
            ? [{ value: "new-id", label: "New choice", description: "Latest result" }]
            : [],
        total: keywords === "new" ? 1 : 0,
        page,
        page_size: 20,
      };
    });
  mount();
  fireEvent.click(screen.getByRole("combobox", { name: "Dataset name", exact: true }));
  const input = screen.getByRole("combobox", { name: "Dataset name", exact: true });
  fireEvent.change(input, { target: { value: "old" } });
  await waitFor(() => expect(resolveOld).toBeDefined());
  fireEvent.change(input, { target: { value: "new" } });
  await screen.findByRole("option", { name: /New choice/ });
  expect(oldSignal?.aborted).toBe(true);
  await act(async () => {
    resolveOld?.({
      options: [{ value: "old-id", label: "Old choice", description: "Stale result" }],
      total: 1,
      page: 1,
      page_size: 20,
    });
  });
  expect(screen.queryByRole("option", { name: /Old choice/ })).not.toBeInTheDocument();
  expect(screen.getByRole("option", { name: /New choice/ })).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "no match" } });
  expect(screen.queryByRole("option", { name: /New choice/ })).not.toBeInTheDocument();
  expect(await screen.findByText("No matching options")).toBeInTheDocument();
});
