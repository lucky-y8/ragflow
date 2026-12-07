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

import type { ProviderConfig } from "../types";
import { GenericApiKeyConfig } from "./generic-api-key-config";
import { LocalLlmConfigs } from "./local-llm-configs";
import { ProviderConfigMap } from "./provider-config-map";
import { BedrockConfig } from "./bedrock-config";

/**
 * Resolve copied provider-specific fields before the generic API key form.
 * 优先使用复制的供应商专属字段，否则使用通用 API Key 表单。
 */
export function getProviderConfig(llmFactory: string): ProviderConfig {
  if (llmFactory === BedrockConfig.llmFactory) return BedrockConfig;
  if (ProviderConfigMap[llmFactory]) {
    return ProviderConfigMap[llmFactory];
  }

  if (LocalLlmConfigs[llmFactory]) {
    return LocalLlmConfigs[llmFactory];
  }

  return {
    ...GenericApiKeyConfig,
    llmFactory,
  };
}
