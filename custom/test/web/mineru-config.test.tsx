import { renderHook } from "@testing-library/react";
import { useRef } from "react";

import { LLMFactory } from "@/constants/llm";
import {
  SAVED_CREDENTIAL_MASK,
  useInstanceSaveState,
  useProviderInitialValues,
} from "@/pages/user-setting/setting-model/instance-card/hooks";
import { ProviderConfigMap } from "@/pages/user-setting/setting-model/provider-schema/field-config/provider-config-map";

jest.mock("@/components/dynamic-form", () => ({
  FormFieldType: new Proxy({}, { get: (_target, key) => String(key) }),
}));
jest.mock("@/hooks/use-llm-request", () => ({}));
jest.mock("@/hooks/common-hooks", () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));
jest.mock("@/pages/user-setting/setting-model/provider-schema/hooks", () => ({
  useProviderFields: jest.fn(),
}));

const Config = ProviderConfigMap[LLMFactory.MinerU];
const ModelInfo = [{ model_name: "MinerU-model", model_type: ["ocr"], max_tokens: 0 }];
const SafeConfig = {
  mineru_apiserver: "https://mineru.example",
  mineru_backend: "pipeline",
  mineru_output_dir: "",
  mineru_delete_output: "1",
};

function mountSavedInstance() {
  const instance = {
    id: "mineru-instance",
    instance_name: "MinerU-test",
    provider_id: "mineru-provider",
    region: "default",
    status: "active",
    base_url: SafeConfig.mineru_apiserver,
    api_key_configured: true,
    api_key_config: SafeConfig,
    credential_status: { mineru_api_token: true },
    credential_masks: { mineru_api_token: `sk-a${"*".repeat(43)}xyz1` },
  };
  let values: Record<string, any>;
  const { result } = renderHook(() => {
    const initialValues = useProviderInitialValues(
      LLMFactory.MinerU,
      instance,
      instance,
      false,
      undefined,
      Config.echoTransform,
    );
    values ??= { ...initialValues };
    const formRef = useRef({ getValues: () => values } as any);
    const modelInfoRef = useRef(ModelInfo);
    return useInstanceSaveState({
      formRef,
      providerName: LLMFactory.MinerU,
      instanceName: instance.instance_name,
      instanceId: instance.id,
      isDraft: false,
      draftName: "",
      instanceDetails: instance,
      initialValues,
      baselineValues: initialValues,
      modelInfoRef,
      submitTransform: Config.submitTransform,
    });
  });
  result.current.markModelsEdited();
  return { values: values!, result };
}

test("editing a saved MinerU instance excludes UI metadata and keeps the payload below the column limit", () => {
  const { values, result } = mountSavedInstance();
  expect(values.mineru_api_token).toBe(SAVED_CREDENTIAL_MASK);
  expect(result.current.getSavePayload()).toBeNull();

  values.mineru_output_dir = "/tmp/parsed";
  const saved = result.current.getSavePayload();
  expect(saved?.payload.api_key).toEqual({
    ...SafeConfig,
    mineru_output_dir: "/tmp/parsed",
    mineru_api_token: "",
  });
  expect(saved?.payload.model_info).toEqual(ModelInfo);
  // The backend keeps the existing token for an unchanged empty credential.
  const persisted = {
    ...saved?.payload.api_key,
    mineru_api_token: "x".repeat(51),
    model_info: ModelInfo,
  };
  expect(JSON.stringify(persisted).length).toBeLessThanOrEqual(512);

  result.current.markSaved();
  expect(result.current.getSavePayload()).toBeNull();
  values.mineru_delete_output = false;
  expect(result.current.getSavePayload()?.payload.api_key).toEqual({
    ...saved?.payload.api_key,
    mineru_delete_output: "0",
  });
});

test.each([
  ["replacement-token", "replacement-token"],
  ["", null],
])("keeps explicit token replacement/removal working (%s)", (input, expected) => {
  const { values, result } = mountSavedInstance();
  values.mineru_api_token = input;
  expect(result.current.getSavePayload()?.payload.api_key).toEqual({
    ...SafeConfig,
    mineru_api_token: expected,
  });
});

test("verification and saving use the same connection settings, without nested form state", () => {
  const values = {
    ...SafeConfig,
    mineru_api_token: "replacement-token",
    mineru_backend: "hybrid-http-client",
    mineru_server_url: "http://inference.example",
    mineru_delete_output: false,
    instance_name: "MinerU-test",
    api_key_config: SafeConfig,
    api_key_configured: true,
    credential_status: { mineru_api_token: true },
    credential_masks: { mineru_api_token: "********" },
    model_info: ModelInfo,
    unrelated: { secret: "not-a-provider-setting" },
  };
  const expected = {
    ...SafeConfig,
    mineru_api_token: "replacement-token",
    mineru_backend: "hybrid-http-client",
    mineru_server_url: "http://inference.example",
    mineru_delete_output: "0",
  };
  expect(Config.submitTransform?.(values).api_key).toEqual(expected);
  expect(Config.verifyTransform?.(values).apiKey).toEqual(expected);
  expect(
    Config.submitTransform?.({ ...values, mineru_backend: "pipeline" }).api_key,
  ).not.toHaveProperty("mineru_server_url");
});
