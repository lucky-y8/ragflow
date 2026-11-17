import { registerNextServer } from "@/utils/register-server";
import { isAxiosError, isCancel, type AxiosResponse } from "axios";
import type { KeywordSearchRequest, KeywordSearchResult } from "./types";

const KeywordSearchService = registerNextServer({
  search: { url: "/api/v1/datasets/keyword_search", method: "post" },
});

type KeywordSearchResponse = {
  code: number;
  message?: string;
  data?: KeywordSearchResult;
};

// Reuse the shared HTTP client for authentication and request cancellation.
// 复用统一 HTTP 客户端处理认证与请求取消。
export async function searchKeywords(
  payload: KeywordSearchRequest,
  signal?: AbortSignal,
): Promise<KeywordSearchResult> {
  let response: AxiosResponse<KeywordSearchResponse>;
  try {
    // Translate errors in the view instead of showing a second, untranslated toast.
    // 由页面翻译报错，避免同时显示一个未翻译的全局弹窗。
    response = await KeywordSearchService.search(
      { data: payload, signal, skipGlobalErrorNotification: true },
      true,
    );
  } catch (error: unknown) {
    if (isCancel(error)) throw error;
    if (isAxiosError<KeywordSearchResponse>(error)) {
      if (typeof error.response?.data?.message === "string" && error.response.data.message) {
        throw new Error(error.response.data.message);
      }
      if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
        throw new Error("Keyword search request timed out. Please try a smaller document scope.");
      }
      if (!error.response) throw new Error("Unable to reach the server. Please try again.");
    }
    throw new Error("Keyword search failed. Please try again.");
  }
  if (response.data?.code !== 0 || !response.data?.data) {
    throw new Error(response.data?.message || "Keyword search failed. Please try again.");
  }
  return response.data.data;
}
