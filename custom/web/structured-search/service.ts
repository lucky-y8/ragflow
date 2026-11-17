import { registerNextServer } from "@/utils/register-server";
import { isAxiosError, isCancel, type AxiosResponse } from "axios";
import type { StructuredSearchRequest, StructuredSearchResult } from "./types";

const StructuredSearchService = registerNextServer({
  search: { url: "/api/v1/datasets/structured_search", method: "post" },
});

type StructuredSearchResponse = {
  code: number;
  message?: string;
  data?: StructuredSearchResult;
};

// Reuse the shared HTTP client for authentication and request cancellation.
// 复用统一 HTTP 客户端处理认证与请求取消。
export async function searchStructuredRecords(
  payload: StructuredSearchRequest,
  signal?: AbortSignal,
): Promise<StructuredSearchResult> {
  let response: AxiosResponse<StructuredSearchResponse>;
  try {
    // Translate errors in the view instead of showing a second, untranslated toast.
    // 由页面翻译报错，避免同时显示一个未翻译的全局弹窗。
    response = await StructuredSearchService.search(
      { data: payload, signal, skipGlobalErrorNotification: true },
      true,
    );
  } catch (error: unknown) {
    if (isCancel(error)) throw error;
    if (isAxiosError<StructuredSearchResponse>(error)) {
      if (typeof error.response?.data?.message === "string" && error.response.data.message) {
        throw new Error(error.response.data.message);
      }
      if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        throw new Error(
          "Structured search request timed out. Please try a smaller document scope.",
        );
      }
      if (!error.response) throw new Error("Unable to reach the server. Please try again.");
    }
    throw new Error("Structured search failed. Please try again.");
  }
  if (response.data?.code !== 0 || !response.data?.data) {
    throw new Error(response.data?.message || "Structured search failed. Please try again.");
  }
  return response.data.data;
}
