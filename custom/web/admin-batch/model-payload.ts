import { getProviderConfig } from "./model-config/provider-schema/field-config";
import type { IProviderModelItem } from "@/interfaces/request/llm";
import type { ModelDistribution } from "./service";

// Apply the copied provider transforms, including structured OCR credentials.
// 应用复制的供应商转换规则，包括 OCR 等结构化凭据。
export function modelDistribution(
  provider: string,
  values: Record<string, unknown>,
  models: IProviderModelItem[],
  defaults: Record<string, string>,
  overwrite: boolean,
  regions: Map<string, string>,
): ModelDistribution {
  const info = models.map((model) => ({
    model_name: model.name,
    model_type: model.model_types,
    max_tokens: model.max_tokens,
    extra: { ...model.extra, is_tools: model.features?.includes("is_tools") ?? false },
  }));
  const config = getProviderConfig(provider);
  const payload: Record<string, unknown> =
    config.submitTransform?.({ ...values, model_info: info }) ?? values;
  const key = payload.api_key ?? "";
  const url = String(payload.base_url ?? "");
  return {
    provider,
    instance: String(values.instance_name ?? "").trim(),
    api_key: typeof key === "string" ? key : JSON.stringify(key),
    base_url: url,
    region: String(payload.region ?? regions.get(url) ?? "default"),
    models: info,
    defaults,
    overwrite,
  };
}

// Restore a preview draft locally; no stored user credentials are requested.
// 在本地恢复预览草稿，不读取任何用户已保存的密钥。
export function providerDraft(
  initial: ModelDistribution | undefined,
): Record<string, unknown> | undefined {
  if (!initial) return undefined;
  let key: unknown = initial.api_key;
  try {
    const parsed: unknown = JSON.parse(initial.api_key);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) key = parsed;
  } catch {
    /* Plain keys are valid. 普通字符串密钥同样有效。 */
  }
  const object =
    key && typeof key === "object" && !Array.isArray(key) ? (key as Record<string, unknown>) : {};
  const config = getProviderConfig(initial.provider);
  return {
    ...object,
    api_key: typeof key === "string" ? key : (object.api_key ?? ""),
    ...config.echoTransform?.({
      ...object,
      api_key: key,
      api_key_config: object,
      base_url: initial.base_url,
    }),
    instance_name: initial.instance,
    base_url: initial.base_url,
    region: initial.region,
  };
}
