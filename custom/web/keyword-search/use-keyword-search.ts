import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { searchKeywords } from "./service";
import type { KeywordSearchRequest, KeywordSearchResult } from "./types";

// Include the full request so keyword, scope, case, and page cannot share results.
// 查询键包含完整请求，避免关键词、范围、大小写和页码不同却复用结果。
const KeywordSearchKeys = {
  results: (
    request: KeywordSearchRequest | null,
  ): readonly ["keyword-search", KeywordSearchRequest | null] =>
    ["keyword-search", request] as const,
};

export function useKeywordSearch(
  request: KeywordSearchRequest | null,
): UseQueryResult<KeywordSearchResult, Error> {
  // Avoid automatic rescans and discard inactive results after leaving the view.
  // 避免自动触发耗时扫描，并在离开视图后清理不再使用的查询结果。
  return useQuery({
    queryKey: KeywordSearchKeys.results(request),
    queryFn: ({ signal }) => searchKeywords(request!, signal),
    enabled: request !== null,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
    gcTime: 0,
  });
}
