import axios from "axios";
import { adminRequest } from "@/services/admin-service";
import { DatasetService } from "@custom/admin-datasets/service";
import message from "@/components/ui/message";
import { adminStorage } from "@/utils/authorization-util";

jest.mock("@/components/ui/message", () => ({ __esModule: true, default: { error: jest.fn() } }));
jest.mock("@/utils/simple-history-util", () => ({ history: { push: jest.fn() } }));
jest.mock("@/utils/api", () => ({ __esModule: true, default: {} }));
jest.mock("@/locales/config", () => ({ __esModule: true, default: { t: (key: string) => key } }));
jest.mock("@/utils/request", () => ({ ResultCode: {}, RetcodeMessage: {} }));
jest.mock("@/utils/authorization-util", () => ({
  adminStorage: { getAuthorization: () => "Bearer local-test-session", removeAll: jest.fn() },
}));
const OriginalAdapter = adminRequest.defaults.adapter;
afterEach(() => {
  adminRequest.defaults.adapter = OriginalAdapter;
  jest.clearAllMocks();
});

test("filter lookup sends paginated fuzzy keywords with the current admin session", async () => {
  adminRequest.defaults.adapter = async (config) => {
    expect(config.url).toBe("/api/v1/admin/platform/dataset-filter-options");
    expect(config.params).toEqual({ kind: "workspace", keywords: "采购", page: 2, page_size: 20 });
    expect(config.headers.get("Authorization")).toBe("Bearer local-test-session");
    return {
      data: { code: 0, data: { options: [], page: 2, page_size: 20, total: 0 } },
      status: 200,
      statusText: "OK",
      config,
      headers: {},
    };
  };
  const data = await DatasetService.filterOptions(
    "workspace",
    "采购",
    2,
    new AbortController().signal,
  );
  expect(data).toEqual({ options: [], page: 2, page_size: 20, total: 0 });
});
test("cancelled or offline option lookups keep their errors without clearing the session", async () => {
  for (const error of [
    new axios.CanceledError("new search"),
    new axios.AxiosError("Network Error", "ERR_NETWORK"),
  ]) {
    adminRequest.defaults.adapter = async () => {
      throw error;
    };
    await expect(
      DatasetService.filterOptions("user", "alice", 1, new AbortController().signal),
    ).rejects.toBe(error);
  }
  expect(message.error).not.toHaveBeenCalled();
  expect(adminStorage.removeAll).not.toHaveBeenCalled();
});
