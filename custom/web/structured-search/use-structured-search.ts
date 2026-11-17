import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { searchStructuredRecords } from "./service";
import type { StructuredSearchRequest, StructuredSearchResult } from "./types";

// Include the field keyword, dataset, and page in the query key.
// 查询键包含字段关键词、知识库和页码。
const StructuredSearchKeys = {
  results: (
    request: StructuredSearchRequest | null,
  ): readonly ["structured-search", StructuredSearchRequest | null] =>
    ["structured-search", request] as const,
};

export function useStructuredSearch(
  request: StructuredSearchRequest | null,
): UseQueryResult<StructuredSearchResult, Error> {
  // Avoid automatic rescans and discard inactive results after leaving the view.
  // 避免自动触发耗时扫描，并在离开视图后清理不再使用的查询结果。
  return useQuery({
    queryKey: StructuredSearchKeys.results(request),
    queryFn: ({ signal }) => searchStructuredRecords(request!, signal),
    enabled: request !== null,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
    gcTime: 0,
  });
}
