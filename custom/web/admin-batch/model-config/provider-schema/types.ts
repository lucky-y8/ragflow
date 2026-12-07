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

import type { FormFieldConfig, FormFieldType } from "@/components/dynamic-form";

// Provider fields copied from model settings; batch requests use only draft and submit data.
// 供应商字段复制自模型设置，批量请求只使用草稿和提交数据。
export type SelectOption = { label: string; value: string; regionKey?: string };
export type FactoryTextResolver = (factory: string) => string;
export interface FieldConfig {
  name: string;
  label: string;
  type: FormFieldType | "inputSelect";
  required?: boolean;
  placeholder?: string | FactoryTextResolver;
  tooltip?: string | FactoryTextResolver;
  options?: SelectOption[];
  translateOptions?: boolean;
  defaultValue?: unknown;
  autoComplete?: string;
  validation?: FormFieldConfig["validation"];
  shouldRender?:
    | ((values: Record<string, unknown>) => boolean)
    | "hideWhenInstanceExists"
    | "modelTypeIncludesChat"
    | "showBaseUrl"
    | "showGroupId";
}
export interface ProviderConfig {
  llmFactory: string;
  title: string;
  fields: FieldConfig[];
  submitTransform?: (values: Record<string, unknown>) => Record<string, unknown>;
  echoTransform?: (instance: Record<string, unknown>) => Record<string, unknown>;
  docLink?: string;
  docLinkI18nKey?: string;
  docLinkText?: string;
}
