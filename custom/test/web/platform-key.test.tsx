import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PlatformKeyPage from "@custom/platform-key";
import { PlatformKeyService } from "@custom/platform-key/service";
import { localExpiry, resolveExpiry } from "@custom/platform-key/expiry";
type KeyState = import("@custom/platform-key/service").KeyState;
type KeyList = import("@custom/platform-key/service").KeyList;

jest.mock("@/locales/config", () => {
  const i18n = require("i18next").createInstance();
  i18n
    .use(require("react-i18next").initReactI18next)
    .init({ lng: "en", fallbackLng: "en", initImmediate: false, resources: {} });
  return { __esModule: true, default: i18n };
});
jest.mock("@/components/spotlight", () => ({ __esModule: true, default: () => null }));
jest.mock("@custom/platform-key/service", () => ({
  PlatformKeyService: { get: jest.fn(), save: jest.fn(), remove: jest.fn() },
}));

const Existing: KeyState = {
  id: 1,
  name: "ERP",
  version: 2,
  hint: "rf_platform_…test",
  enabled: true,
  all_scopes: false,
  scopes: [],
  expires_at: null,
  last_used_at: null,
  updated_at: "",
  updated_by: "",
};
const Empty: KeyList = {
  keys: [],
  catalog: [
    {
      id: "GET /api/v1/admin/platform/users",
      method: "GET",
      path: "/api/v1/admin/platform/users",
      group: "users",
    },
  ],
};

function mount(state: KeyList) {
  jest.mocked(PlatformKeyService.get).mockResolvedValue(state);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PlatformKeyPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => jest.clearAllMocks());

test("new keys default to permanent access to all catalog endpoints", async () => {
  jest.mocked(PlatformKeyService.save).mockResolvedValue({ id: 1, version: 1, token: "" });
  mount(Empty);
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Default" } });
  expect(screen.getByRole("radio", { name: "Permanent" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "All listed APIs" })).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Generate key" }));
  await waitFor(() =>
    expect(PlatformKeyService.save).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ enabled: true, all_scopes: true, expires_at: null }),
      false,
    ),
  );
});

test("creates another scoped key with a one-time secret without replacing the existing key", async () => {
  jest.mocked(PlatformKeyService.save).mockImplementation(async (_id, policy) => {
    jest.mocked(PlatformKeyService.get).mockResolvedValue({
      ...Empty,
      keys: [Existing, { ...Existing, ...policy, id: 2, version: 1, hint: "rf_platform_…next" }],
    });
    return { id: 2, version: 1, token: "one-time-platform-key" };
  });
  mount({ ...Empty, keys: [Existing] });
  const create = await screen.findByRole("button", { name: "New key" });
  await waitFor(() => expect(create).toBeEnabled());
  fireEvent.click(create);
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "CRM" } });
  fireEvent.click(screen.getByRole("radio", { name: "Permanent" }));
  fireEvent.click(screen.getByRole("radio", { name: "Selected APIs only" }));
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Generate key" }));
  await waitFor(() =>
    expect(PlatformKeyService.save).toHaveBeenCalledWith(
      null,
      expect.objectContaining({
        name: "CRM",
        enabled: true,
        all_scopes: false,
        scopes: ["GET /api/v1/admin/platform/users"],
        version: 0,
        expires_at: null,
      }),
      false,
    ),
  );
  expect(await screen.findByDisplayValue("one-time-platform-key")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "I have saved the key" }));
  await waitFor(() =>
    expect(screen.queryByDisplayValue("one-time-platform-key")).not.toBeInTheDocument(),
  );
  expect(screen.getByText("rf_platform_…test")).toBeVisible();
  expect(screen.getByText("rf_platform_…next")).toBeVisible();
});

test("confirmation rotates only the selected key", async () => {
  jest
    .mocked(PlatformKeyService.save)
    .mockResolvedValue({ id: 2, version: 5, token: "rotated-key" });
  mount({ ...Empty, keys: [Existing, { ...Existing, id: 2, name: "CRM", version: 4 }] });
  fireEvent.click(await screen.findByRole("button", { name: "Edit CRM" }));
  fireEvent.click(screen.getByRole("button", { name: "Regenerate key" }));
  expect(PlatformKeyService.save).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toHaveTextContent("Only this platform key");
  fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
  await waitFor(() =>
    expect(PlatformKeyService.save).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ name: "CRM", version: 4 }),
      true,
    ),
  );
});

test("policy changes preserve the credential and unchanged expired timestamps", async () => {
  const expires = "2020-01-01T10:20:30.123Z";
  jest.mocked(PlatformKeyService.save).mockResolvedValue({ id: 1, version: 3, token: "" });
  mount({ ...Empty, keys: [{ ...Existing, expires_at: expires }] });
  fireEvent.click(await screen.findByRole("button", { name: "Edit ERP" }));
  fireEvent.click(screen.getByRole("radio", { name: "All listed APIs" }));
  expect(screen.getByRole("checkbox")).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Save policy" }));
  await waitFor(() =>
    expect(PlatformKeyService.save).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ all_scopes: true, expires_at: expires, version: 2 }),
      false,
    ),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("deletes only the confirmed key and keeps other rows", async () => {
  jest.mocked(PlatformKeyService.remove).mockImplementation(async () => {
    jest.mocked(PlatformKeyService.get).mockResolvedValue({ ...Empty, keys: [Existing] });
  });
  mount({ ...Empty, keys: [Existing, { ...Existing, id: 2, name: "CRM", version: 4 }] });
  fireEvent.click(await screen.findByRole("button", { name: "Delete CRM" }));
  expect(PlatformKeyService.remove).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(PlatformKeyService.remove).toHaveBeenCalledWith(2, 4));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Edit CRM" })).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("button", { name: "Edit ERP" })).toBeVisible();
});

test.each([
  ["7 days", 7],
  ["30 days", 30],
] as const)("creates keys with %s from submission", async (label, days) => {
  jest.mocked(PlatformKeyService.save).mockResolvedValue({ id: 1, version: 1, token: "" });
  mount(Empty);
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Timed" } });
  fireEvent.click(screen.getByRole("radio", { name: label }));
  const before = Date.now();
  fireEvent.click(screen.getByRole("button", { name: "Generate key" }));
  await waitFor(() => expect(PlatformKeyService.save).toHaveBeenCalled());
  const expiry = new Date(
    jest.mocked(PlatformKeyService.save).mock.calls[0][1].expires_at!,
  ).getTime();
  expect(expiry).toBeGreaterThanOrEqual(before + days * 86400000);
  expect(expiry).toBeLessThanOrEqual(Date.now() + days * 86400000);
});

test("custom expiration requires a date and submits the selected local time", async () => {
  jest.mocked(PlatformKeyService.save).mockResolvedValue({ id: 1, version: 1, token: "" });
  mount(Empty);
  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Custom" } });
  fireEvent.click(screen.getByRole("radio", { name: "Custom" }));
  fireEvent.click(screen.getByRole("button", { name: "Generate key" }));
  expect(PlatformKeyService.save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Custom expiration (local time)"), {
    target: { value: "2099-08-09T15:00" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Generate key" }));
  await waitFor(() =>
    expect(PlatformKeyService.save).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ expires_at: new Date("2099-08-09T15:00").toISOString() }),
      false,
    ),
  );
});

test("expiration conversion does not extend stored deadlines", () => {
  const now = new Date("2030-01-01T00:00:00Z");
  const original = "2020-01-01T00:00:00.123Z";
  expect(resolveExpiry("custom", localExpiry(original), original, now)).toBe(original);
  expect(resolveExpiry("permanent", "", original, now)).toBeNull();
  expect(() => resolveExpiry("custom", "2020-02-02T00:00", original, now)).toThrow("future date");
  expect(resolveExpiry("7d", "", null, now)).toBe("2030-01-08T00:00:00.000Z");
  expect(resolveExpiry("30d", "", null, now)).toBe("2030-01-31T00:00:00.000Z");
});
