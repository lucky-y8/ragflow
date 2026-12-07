/*
 *  Copyright 2026 The InfiniFlow Authors. All Rights Reserved.
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

import { FormFieldType } from "@/components/dynamic-form";
import { LLMFactory } from "@/constants/llm";
import { buildMineruApiKey } from "@custom/model-provider/mineru-config";
import type { ProviderConfig } from "../types";
import { parseApiKeyAsObject } from "./utils";

const buildAzureApiKey = (values: Record<string, unknown>) =>
  values.api_version
    ? { api_key: values.api_key ?? "", api_version: values.api_version }
    : (values.api_key ?? "");

/**
 * Factory configuration mapping table
 * key: LLMFactory value
 * value: ProviderConfig
 */
export const ProviderConfigMap: Record<string, ProviderConfig> = {
  [LLMFactory.AzureOpenAI]: {
    llmFactory: LLMFactory.AzureOpenAI,
    title: "Azure OpenAI",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "api_key",
        label: "apiKey",
        type: FormFieldType.Password,
        required: false,
        placeholder: "apiKeyMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "apiKeyMessage" },
      },
      {
        name: "base_url",
        label: "addLlmBaseUrl",
        type: "inputSelect",
        required: true,
        placeholder: "baseUrlNameMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "baseUrlNameMessage" },
      },
      {
        name: "api_version",
        label: "apiVersion",
        type: FormFieldType.Text,
        required: false,
        placeholder: "apiVersionMessage",
        defaultValue: "2024-10-21",
      },
    ],
    submitTransform: (values) => {
      const apiKey = buildAzureApiKey(values);
      return {
        instance_name: values.instance_name,
        llm_factory: LLMFactory.AzureOpenAI,
        base_url: values.base_url,
        api_key: apiKey,
      };
    },
  },
  [LLMFactory.VolcEngine]: {
    llmFactory: LLMFactory.VolcEngine,
    title: "VolcEngine",
    docLink: "https://www.volcengine.com/docs/82379/1302008",
    docLinkI18nKey: "ollamaLink",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "api_key",
        label: "addArkApiKey",
        type: FormFieldType.Password,
        required: true,
        placeholder: "ArkApiKeyMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "ArkApiKeyMessage" },
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.VolcEngine,
      api_key: values.api_key,
    }),
  },
  [LLMFactory.GoogleCloud]: {
    llmFactory: LLMFactory.GoogleCloud,
    title: "Google Cloud",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "google_project_id",
        label: "addGoogleProjectID",
        type: FormFieldType.Text,
        required: true,
        placeholder: "GoogleProjectIDMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "GoogleProjectIDMessage" },
      },
      {
        name: "google_region",
        label: "addGoogleRegion",
        type: FormFieldType.Text,
        required: true,
        placeholder: "GoogleRegionMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "GoogleRegionMessage" },
      },
      {
        name: "google_service_account_key",
        label: "addGoogleServiceAccountKey",
        type: FormFieldType.Password,
        required: true,
        placeholder: "GoogleServiceAccountKeyMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "GoogleServiceAccountKeyMessage" },
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.GoogleCloud,
      api_key: {
        google_project_id: values.google_project_id,
        google_region: values.google_region,
        google_service_account_key: values.google_service_account_key,
      },
    }),
    echoTransform: (instance) => ({
      google_project_id: instance.google_project_id ?? "",
      google_region: instance.google_region ?? "",
      google_service_account_key: instance.google_service_account_key ?? "",
    }),
  },
  [LLMFactory.TencentCloud]: {
    llmFactory: LLMFactory.TencentCloud,
    title: "Tencent Cloud",
    docLink: "https://cloud.tencent.com/document/api/1093/37823",
    docLinkI18nKey: "TencentCloudLink",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "TencentCloud_sid",
        label: "addTencentCloudSID",
        type: FormFieldType.Text,
        required: true,
        placeholder: "TencentCloudSIDMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "TencentCloudSIDMessage" },
      },
      {
        name: "TencentCloud_sk",
        label: "addTencentCloudSK",
        type: FormFieldType.Text,
        required: true,
        placeholder: "TencentCloudSKMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "TencentCloudSKMessage" },
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.TencentCloud,
      api_key: {
        TencentCloud_sid: values.TencentCloud_sid,
        TencentCloud_sk: values.TencentCloud_sk,
      },
    }),
    echoTransform: (instance) => ({
      TencentCloud_sid: instance.TencentCloud_sid ?? "",
      TencentCloud_sk: instance.TencentCloud_sk ?? "",
    }),
  },
  [LLMFactory.BaiduYiYan]: {
    llmFactory: LLMFactory.BaiduYiYan,
    title: "Baidu YiYan",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "api_key",
        label: "apiKey",
        type: FormFieldType.Password,
        required: true,
        placeholder: "apiKeyMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "apiKeyMessage" },
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.BaiduYiYan,
      api_key: values.api_key,
    }),
  },
  [LLMFactory.FishAudio]: {
    llmFactory: LLMFactory.FishAudio,
    title: "Fish Audio",
    docLink: "https://fish.audio",
    docLinkI18nKey: "FishAudioLink",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "fish_audio_ak",
        label: "addFishAudioAK",
        type: FormFieldType.Text,
        required: true,
        placeholder: "FishAudioAKMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "FishAudioAKMessage" },
      },
      {
        name: "fish_audio_refid",
        label: "addFishAudioRefID",
        type: FormFieldType.Text,
        required: true,
        placeholder: "FishAudioRefIDMessage",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "FishAudioRefIDMessage" },
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.FishAudio,
      api_key: {
        fish_audio_ak: values.fish_audio_ak,
        fish_audio_refid: values.fish_audio_refid,
      },
    }),
    echoTransform: (instance) => ({
      fish_audio_ak: instance.fish_audio_ak ?? "",
      fish_audio_refid: instance.fish_audio_refid ?? "",
    }),
  },
  [LLMFactory.OpenDataLoader]: {
    llmFactory: LLMFactory.OpenDataLoader,
    title: "OpenDataLoader",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "opendataloader_api_key",
        label: "apiKey",
        type: FormFieldType.Password,
        required: false,
        placeholder: "apiKeyPlaceholder",
      },
      {
        name: "opendataloader_apiserver",
        label: "baseUrl",
        type: FormFieldType.Text,
        required: true,
        placeholder: "opendataloaderApiserverPlaceholder",
        validation: { message: "opendataloaderApiserverMessage" },
      },
    ],
    submitTransform: (values) => {
      const cfg: Record<string, unknown> = {};
      if (values.opendataloader_apiserver) {
        cfg.opendataloader_apiserver = values.opendataloader_apiserver;
      }
      if (values.opendataloader_api_key) {
        cfg.opendataloader_api_key = values.opendataloader_api_key;
      }
      return {
        instance_name: values.instance_name,
        llm_factory: LLMFactory.OpenDataLoader,
        api_key: cfg,
        base_url: "",
      };
    },
    echoTransform: (instance) => {
      const obj = parseApiKeyAsObject(instance.api_key_config) ?? {};
      return {
        opendataloader_apiserver: obj.opendataloader_apiserver ?? "",
        opendataloader_api_key: obj.opendataloader_api_key ?? "",
      };
    },
  },
  [LLMFactory.PaddleOCR]: {
    llmFactory: LLMFactory.PaddleOCR,
    title: "PaddleOCR",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "paddleocr_access_token",
        label: "paddleocrAccessToken",
        type: FormFieldType.Password,
        required: false,
        placeholder: "paddleocrAccessTokenPlaceholder",
        autoComplete: "new-password",
        validation: { message: "paddleocrAccessTokenMessage" },
      },
      {
        name: "paddleocr_api_url",
        label: "paddleocrApiUrl",
        type: "inputSelect",
        required: true,
        placeholder: "paddleocrApiUrlPlaceholder",
        autoComplete: "new-password",
        validation: { message: "paddleocrApiUrlMessage" },
      },
      {
        name: "paddleocr_algorithm",
        label: "paddleocrAlgorithm",
        type: FormFieldType.Select,
        required: false,
        defaultValue: "PaddleOCR-VL",
        placeholder: "paddleocrSelectAlgorithm",
        options: [
          { label: "PaddleOCR-VL-1.6", value: "PaddleOCR-VL-1.6" },
          { label: "PaddleOCR-VL-1.5", value: "PaddleOCR-VL-1.5" },
          { label: "PaddleOCR-VL", value: "PaddleOCR-VL" },
          { label: "PP-OCRv6", value: "PP-OCRv6" },
          { label: "PP-OCRv5", value: "PP-OCRv5" },
          { label: "PP-StructureV3", value: "PP-StructureV3" },
        ],
      },
    ],
    submitTransform: (values) => {
      const cfg: Record<string, unknown> = {};
      if (values.paddleocr_api_url) cfg.paddleocr_api_url = values.paddleocr_api_url;
      if (values.paddleocr_access_token) cfg.paddleocr_access_token = values.paddleocr_access_token;
      if (values.paddleocr_algorithm) cfg.paddleocr_algorithm = values.paddleocr_algorithm;
      return {
        instance_name: values.instance_name,
        llm_factory: LLMFactory.PaddleOCR,
        api_key: cfg,
        base_url: "",
      };
    },
    echoTransform: (instance) => {
      const obj = parseApiKeyAsObject(instance.api_key_config) ?? {};
      return {
        paddleocr_api_url: obj.paddleocr_api_url ?? "",
        paddleocr_access_token: obj.paddleocr_access_token ?? "",
        paddleocr_algorithm: obj.paddleocr_algorithm ?? "PaddleOCR-VL",
      };
    },
  },
  [LLMFactory.PaddleOCRLocal]: {
    llmFactory: LLMFactory.PaddleOCRLocal,
    title: "PaddleOCR.local",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "paddleocr_access_token",
        label: "paddleocrAccessToken",
        type: FormFieldType.Password,
        required: false,
        placeholder: "paddleocrAccessTokenPlaceholder",
        autoComplete: "new-password",
        validation: { message: "paddleocrAccessTokenMessage" },
      },
      {
        name: "paddleocr_api_url",
        label: "paddleocrApiUrl",
        type: "inputSelect",
        required: true,
        placeholder: "paddleocrApiUrlPlaceholder",
        autoComplete: "new-password",
        validation: { message: "paddleocrApiUrlMessage" },
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.PaddleOCRLocal,
      api_key: values.paddleocr_access_token ?? "",
      base_url: values.paddleocr_api_url,
    }),
    echoTransform: (instance) => ({
      paddleocr_api_url: instance.base_url ?? "",
      paddleocr_access_token: instance.api_key ?? "",
    }),
  },
  [LLMFactory.MinerU]: {
    llmFactory: LLMFactory.MinerU,
    title: "MinerU",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "mineru_apiserver",
        label: "mineruApiserver",
        type: FormFieldType.Text,
        autoComplete: "off",
        required: true,
        placeholder: "mineruApiserverPlaceholder",
        validation: { message: "mineruApiserverMessage" },
      },
      {
        name: "mineru_api_token",
        label: "mineruApiToken",
        type: FormFieldType.Password,
        autoComplete: "new-password",
        required: false,
        placeholder: "mineruApiTokenPlaceholder",
        tooltip: "mineruApiTokenTip",
      },
      {
        name: "mineru_output_dir",
        label: "mineruOutputDir",
        type: FormFieldType.Text,
        required: false,
        placeholder: "mineruOutputDirPlaceholder",
      },
      {
        name: "mineru_backend",
        label: "mineruBackend",
        type: FormFieldType.Select,
        required: true,
        defaultValue: "pipeline",
        placeholder: "mineruSelectBackend",
        options: [
          { label: "pipeline (MinerU 3.x)", value: "pipeline" },
          { label: "vlm-engine (MinerU 3.x)", value: "vlm-engine" },
          { label: "hybrid-engine (MinerU 3.x)", value: "hybrid-engine" },
          {
            label: "vlm-http-client (MinerU 3.x)",
            value: "vlm-http-client",
          },
          {
            label: "hybrid-http-client (MinerU 3.x)",
            value: "hybrid-http-client",
          },
          { label: "basic (MinerU 4)", value: "basic" },
          { label: "standard (MinerU 4)", value: "standard" },
          { label: "advanced (MinerU 4)", value: "advanced" },
          { label: "flash (MinerU 4)", value: "flash" },
        ],
        validation: { message: "mineruBackendMessage" },
      },
      {
        name: "mineru_server_url",
        label: "mineruServerUrl",
        type: FormFieldType.Text,
        required: false,
        placeholder: "mineruServerUrlPlaceholder",
        shouldRender: (values: Record<string, unknown>) =>
          values?.mineru_backend === "vlm-http-client" ||
          values?.mineru_backend === "hybrid-http-client",
        validation: { message: "mineruServerUrlMessage" },
      },
      {
        name: "mineru_delete_output",
        label: "mineruDeleteOutput",
        type: FormFieldType.Switch,
        required: false,
        defaultValue: true,
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.MinerU,
      api_key: buildMineruApiKey(values),
      base_url: values.mineru_apiserver ?? "",
    }),
    echoTransform: (instance) => {
      const obj = parseApiKeyAsObject(instance.api_key_config) ?? {};
      const rawDelete = obj.mineru_delete_output;
      return {
        mineru_apiserver:
          typeof instance.base_url === "string" && instance.base_url.trim()
            ? instance.base_url
            : (obj.mineru_apiserver ?? ""),
        mineru_api_token: obj.mineru_api_token ?? "",
        mineru_output_dir: obj.mineru_output_dir ?? "",
        mineru_backend: obj.mineru_backend ?? "pipeline",
        mineru_server_url: obj.mineru_server_url ?? "",
        mineru_delete_output:
          rawDelete === undefined ? true : rawDelete === "1" || rawDelete === true,
      };
    },
  },
  [LLMFactory.SoMark]: {
    llmFactory: LLMFactory.SoMark,
    title: "SoMark",
    fields: [
      {
        name: "instance_name",
        label: "instanceName",
        type: FormFieldType.Text,
        required: true,
        placeholder: "instanceNameMessage",
        tooltip: "instanceNameTip",
        validation: { message: "instanceNameMessage" },
      },
      {
        name: "api_key",
        label: "somark.apiKey",
        type: FormFieldType.Password,
        required: false,
        placeholder: "somark.apiKeyPlaceholder",
        shouldRender: "hideWhenInstanceExists",
      },
      {
        name: "base_url",
        label: "somark.baseUrl",
        type: "inputSelect",
        required: true,
        placeholder: "somark.baseUrlPlaceholder",
        shouldRender: "hideWhenInstanceExists",
        validation: { message: "somark.baseUrlMessage" },
      },
    ],
    submitTransform: (values) => ({
      instance_name: values.instance_name,
      llm_factory: LLMFactory.SoMark,
      api_key: values.api_key ?? "",
      base_url: values.base_url,
    }),
  },
};
