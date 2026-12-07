import { adminRequest } from '@/services/admin-service';
import { isAxiosError } from 'axios';
import type { IAvailableProvider } from '@/interfaces/database/llm';
import type { IProviderModelItem } from '@/interfaces/request/llm';

export interface ModelConnection {
  api_key?: string;
  base_url?: string;
  region?: string;
}
interface CatalogModel extends Partial<IProviderModelItem> {
  name: string;
  context_length?: number;
}

// Self-hosted providers can omit a predefined endpoint in the public catalog.
// 自部署供应商的公共目录可以没有预定义地址。
export type BatchProvider = Omit<IAvailableProvider, 'url' | 'has_instance'> & {
  url: IAvailableProvider['url'] | null;
};

export type BatchKind = 'models' | 'datasets';
export interface BatchTarget {
  user_id?: string;
  tenant_id?: string;
  dataset_id?: string;
}
export interface ModelReference {
  provider: string;
  instance: string;
  name: string;
}
export type DatasetModelType = 'embedding' | 'ocr';
export interface DatasetModelOption extends ModelReference {
  dataset_count: number;
}
export interface DatasetModelCatalog {
  models: DatasetModelOption[];
  total_datasets: number;
}
export interface DistributedModel {
  model_name: string;
  model_type: string[];
  max_tokens: number;
  extra?: Record<string, unknown>;
}
export interface ModelDistribution {
  provider: string;
  instance: string;
  api_key: string;
  base_url: string;
  region: string;
  models: DistributedModel[];
  overwrite: boolean;
  defaults: Record<string, string>;
}
export interface DatasetDistribution {
  embedding?: ModelReference;
  ocr?: ModelReference;
  pdf_method?: string;
  parser_id?: string;
  chunk_size?: number;
  overlap?: number;
  sync_documents: boolean;
  reparse: boolean;
}
export interface BatchInput {
  request_id: string;
  kind: BatchKind;
  targets: BatchTarget[];
  models?: ModelDistribution;
  dataset?: DatasetDistribution;
}
export type BatchStatus =
  | 'pending'
  | 'running'
  | 'waiting'
  | 'succeeded'
  | 'failed'
  | 'skipped'
  | 'completed'
  | 'completed_with_errors';
export interface BatchJob {
  id: string;
  kind: BatchKind;
  status: BatchStatus;
  created_at: string;
}
export interface BatchItem {
  id: number;
  kind: string;
  target_id: string;
  name: string;
  user_id: string;
  tenant_id: string;
  dataset_id: string;
  status: BatchStatus;
  error: string;
  progress: number;
}
export interface BatchPreview {
  items: BatchItem[];
  documents: number;
}
export interface BatchDetail {
  job: BatchJob;
  items: BatchItem[];
  counts: { status: BatchStatus; count: number }[];
}
interface Envelope<T> {
  code: number;
  message: string;
  data: T;
}
const Endpoint = '/api/v1/admin/platform/batches';
function unwrap<T>(body: Envelope<T>): T {
  if (body.code !== 0) throw new Error(body.message);
  return body.data;
}

// Preserve the server's diagnostic message for model discovery and verification.
// 保留模型发现及连接测试的具体服务端错误，避免只显示 HTTP 状态码。
function modelRequestError(error: unknown): never {
  if (isAxiosError<Envelope<unknown>>(error) && error.response?.data?.message) {
    throw new Error(error.response.data.message);
  }
  throw error;
}

// Admin sessions use the shared request layer; provider keys are never persisted in browser storage.
// 超管会话复用统一请求层；供应商密钥不写入浏览器持久存储。
export const BatchService = {
  async datasetModels(
    targets: BatchTarget[],
    modelType: DatasetModelType,
    signal?: AbortSignal,
  ): Promise<DatasetModelCatalog> {
    return unwrap(
      (
        await adminRequest
          .post<Envelope<DatasetModelCatalog>>(
            `${Endpoint}/dataset-models`,
            { targets, model_type: modelType },
            { signal },
          )
          .catch(modelRequestError)
      ).data,
    );
  },
  async models(
    provider: string,
    connection: ModelConnection,
    signal?: AbortSignal,
  ): Promise<IProviderModelItem[]> {
    const result = unwrap(
      (
        await adminRequest
          .post<Envelope<CatalogModel[]>>(
            `${Endpoint}/providers/${encodeURIComponent(provider)}/models`,
            connection,
            { signal },
          )
          .catch(modelRequestError)
      ).data,
    );
    return result.map((model) => ({
      ...model,
      model_types: model.model_types ?? [],
      max_tokens: model.max_tokens ?? model.context_length ?? 0,
      features: model.features ?? [],
    }));
  },
  async verify(
    provider: string,
    connection: ModelConnection,
    model: IProviderModelItem,
    signal?: AbortSignal,
  ): Promise<void> {
    unwrap(
      (
        await adminRequest
          .post<Envelope<null>>(
            `${Endpoint}/providers/${encodeURIComponent(provider)}/connection/verify`,
            {
              ...connection,
              model_info: [
                {
                  model_name: model.name,
                  model_type: model.model_types,
                  max_tokens: model.max_tokens,
                  extra: model.extra,
                },
              ],
            },
            { signal },
          )
          .catch(modelRequestError)
      ).data,
    );
  },
  async providers(): Promise<BatchProvider[]> {
    return unwrap(
      (
        await adminRequest.get<Envelope<BatchProvider[]>>(
          `${Endpoint}/providers`,
        )
      ).data,
    );
  },
  async preview(input: BatchInput): Promise<BatchPreview> {
    return unwrap(
      (
        await adminRequest.post<Envelope<BatchPreview>>(
          `${Endpoint}/preview`,
          input,
        )
      ).data,
    );
  },
  async create(input: BatchInput): Promise<BatchJob> {
    return unwrap(
      (await adminRequest.post<Envelope<BatchJob>>(Endpoint, input)).data,
    );
  },
  async list(): Promise<{ jobs: BatchJob[] }> {
    return unwrap(
      (await adminRequest.get<Envelope<{ jobs: BatchJob[] }>>(Endpoint)).data,
    );
  },
  async detail(id: string, page: number): Promise<BatchDetail> {
    return unwrap(
      (
        await adminRequest.get<Envelope<BatchDetail>>(
          `${Endpoint}/${encodeURIComponent(id)}`,
          {
            params: { page, page_size: 20 },
          },
        )
      ).data,
    );
  },
  async retry(id: string): Promise<void> {
    unwrap(
      (
        await adminRequest.post<Envelope<unknown>>(
          `${Endpoint}/${encodeURIComponent(id)}/retry`,
        )
      ).data,
    );
  },
};
export const BatchKeys = {
  all: () => ['admin', 'batches'] as const,
  list: () => [...BatchKeys.all(), 'list'] as const,
  detail: (id: string, page: number) => [...BatchKeys.all(), id, page] as const,
  providers: () => [...BatchKeys.all(), 'providers'] as const,
  datasetModels: (targets: BatchTarget[], modelType: DatasetModelType) =>
    [
      ...BatchKeys.all(),
      'dataset-models',
      modelType,
      targets.map((target) => target.dataset_id).sort(),
    ] as const,
};
