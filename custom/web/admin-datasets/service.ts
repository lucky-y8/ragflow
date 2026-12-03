import { adminRequest } from "@/services/admin-service";

export interface Dataset {
  id: string;
  name: string;
  description: string;
  tenant_id: string;
  workspace_name: string;
  owner_user_id: string;
  owner_email: string;
  created_by: string;
  creator_email: string;
  document_count: number;
  chunk_count: number;
  parser_id: string;
  permission: "me" | "team";
  create_time: number;
}

export interface Workspace {
  id: string;
  name: string;
  owner_user_id: string;
  owner_email: string;
}
export interface Filters {
  dataset_id: string;
  user_id: string;
  tenant_id: string;
  page: number;
  page_size: number;
}
export type FilterKind = "dataset" | "user" | "workspace";
export interface FilterOption {
  value: string;
  label: string;
  description: string;
}
export interface FilterOptionsPage {
  options: FilterOption[];
  total: number;
  page: number;
  page_size: number;
}
export interface Page<T> {
  total: number;
  page: number;
  page_size: number;
  datasets: T[];
}
export interface WorkspacePage {
  total: number;
  workspaces: Workspace[];
}
export interface DatasetDetail {
  id: string;
  name: string;
  description?: string;
  permission: "me" | "team";
  embedding_model?: string;
  parser_id?: string;
  parse_type?: number;
  pipeline_id?: string | null;
  language?: string;
  document_count?: number;
  chunk_count?: number;
}
export interface DatasetInput {
  name: string;
  description: string;
  permission: "me" | "team";
  embedding_model?: string;
  parse_type?: number;
  parser_id?: string;
}
interface Envelope<T> {
  code: number;
  message: string;
  data: T;
}
function unwrap<T>(body: Envelope<T>): T {
  if (body.code !== 0) throw new Error(body.message);
  return body.data;
}
const workspaceHeaders = (id: string): Record<string, string> => ({ "X-RAGFlow-Tenant-ID": id });

// Reuse administrator sessions; never expose or generate a platform key in this page.
// 复用超管登录会话，页面不读取或生成平台 Key。
export const DatasetService = {
  async filterOptions(
    kind: FilterKind,
    keywords: string,
    page: number,
    signal: AbortSignal,
  ): Promise<FilterOptionsPage> {
    return unwrap(
      (
        await adminRequest.get<Envelope<FilterOptionsPage>>(
          "/api/v1/admin/platform/dataset-filter-options",
          {
            params: { kind, keywords, page, page_size: 20 },
            signal,
          },
        )
      ).data,
    );
  },
  async list(filters: Filters): Promise<Page<Dataset>> {
    return unwrap(
      (
        await adminRequest.get<Envelope<Page<Dataset>>>("/api/v1/admin/platform/datasets", {
          params: filters,
        })
      ).data,
    );
  },
  async workspaces(keywords: string, page: number): Promise<WorkspacePage> {
    return unwrap(
      (
        await adminRequest.get<Envelope<WorkspacePage>>(
          "/api/v1/admin/platform/dataset-workspaces",
          { params: { keywords, page, page_size: 20 } },
        )
      ).data,
    );
  },
  async detail(id: string): Promise<DatasetDetail> {
    return unwrap(
      (
        await adminRequest.get<Envelope<DatasetDetail>>(
          `/api/v1/datasets/${encodeURIComponent(id)}`,
        )
      ).data,
    );
  },
  async create(workspace: string, body: DatasetInput): Promise<DatasetDetail> {
    return unwrap(
      (
        await adminRequest.post<Envelope<DatasetDetail>>("/api/v1/datasets", body, {
          headers: workspaceHeaders(workspace),
        })
      ).data,
    );
  },
  async update(id: string, body: DatasetInput): Promise<DatasetDetail> {
    return unwrap(
      (
        await adminRequest.put<Envelope<DatasetDetail>>(
          `/api/v1/datasets/${encodeURIComponent(id)}`,
          body,
        )
      ).data,
    );
  },
  async remove(dataset: Dataset): Promise<void> {
    unwrap(
      (
        await adminRequest.delete<Envelope<unknown>>("/api/v1/datasets", {
          headers: workspaceHeaders(dataset.tenant_id),
          data: { ids: [dataset.id] },
        })
      ).data,
    );
  },
};
