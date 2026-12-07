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

import { FormFieldType, type FormFieldConfig } from "@/components/dynamic-form";
import { Input } from "@/components/ui/input";
import { InputSelect } from "@/components/ui/input-select";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { LIST_MODEL_FIELD_NAMES, URL_HINT_FIELD_NAMES } from "../constants";
import { getProviderConfig } from "../field-config";
import type { FieldConfig, SelectOption } from "../types";

interface ProviderFieldsParams {
  llmFactory: string;
  initialValues?: Record<string, unknown>;
  baseUrlOptions: SelectOption[];
  urlHint?: string;
}
interface ProviderFields {
  fields: FormFieldConfig[];
  defaultValues: Record<string, unknown>;
  baseUrlRegionMaps: Record<string, Map<string, string>>;
}

// Keep the copied field rules and controls, with no personal-account queries or writes.
// 保留复制的字段规则和控件，不发起个人账户查询或写入。
export function useProviderFields({
  llmFactory,
  initialValues,
  baseUrlOptions,
  urlHint,
}: ProviderFieldsParams): ProviderFields {
  const { t } = useTranslation("translation", { keyPrefix: "setting" });
  const config = useMemo(() => getProviderConfig(llmFactory), [llmFactory]);
  const baseUrlRegionMaps = useMemo(() => {
    const maps: Record<string, Map<string, string>> = {};
    for (const field of config.fields) {
      if (field.type !== "inputSelect") continue;
      const options = field.options?.length ? field.options : baseUrlOptions;
      maps[field.name] = new Map(
        options
          .filter((option) => !!option.regionKey)
          .map((option) => [option.value, option.regionKey!]),
      );
    }
    return maps;
  }, [config.fields, baseUrlOptions]);
  const fields = useMemo<FormFieldConfig[]>(() => {
    const translate = (text: FieldConfig["placeholder"]): string | undefined =>
      text ? t(typeof text === "function" ? text(llmFactory) : text) : undefined;
    const visible = (rule: FieldConfig["shouldRender"]): FormFieldConfig["shouldRender"] => {
      if (typeof rule === "function") return rule;
      if (rule === "showBaseUrl") return () => baseUrlOptions.length > 0;
      if (rule === "showGroupId") return () => llmFactory.toLowerCase() === "minimax";
      return undefined;
    };
    return config.fields
      .filter((field) => !LIST_MODEL_FIELD_NAMES.has(field.name))
      .map((field): FormFieldConfig => {
        const placeholder =
          urlHint && URL_HINT_FIELD_NAMES.has(field.name) ? urlHint : translate(field.placeholder);
        const common = {
          name: field.name,
          label: t(field.label),
          required: field.required,
          placeholder,
          tooltip: translate(field.tooltip),
          options: field.options?.map((option) => ({
            ...option,
            label: field.translateOptions ? t(option.label) : option.label,
          })),
          defaultValue: field.defaultValue,
          autoComplete: field.autoComplete,
          validation: field.validation
            ? {
                ...field.validation,
                message: field.validation.message ? t(field.validation.message) : undefined,
              }
            : undefined,
          shouldRender: visible(field.shouldRender),
        };
        if (field.type !== "inputSelect") return { ...common, type: field.type };
        const options = field.options?.length ? field.options : baseUrlOptions;
        return {
          ...common,
          type: FormFieldType.Custom,
          render: (props) =>
            options.length ? (
              <InputSelect
                {...props}
                value={String(props.value ?? "")}
                onChange={props.onChange}
                options={options}
                placeholder={placeholder}
                autoComplete={field.autoComplete}
              />
            ) : (
              <Input {...props} placeholder={placeholder} autoComplete={field.autoComplete} />
            ),
        };
      });
  }, [config.fields, t, llmFactory, baseUrlOptions, urlHint]);
  const defaultValues = useMemo<Record<string, unknown>>(() => {
    if (initialValues) return initialValues;
    const defaults: Record<string, unknown> = {};
    for (const field of config.fields) {
      if (LIST_MODEL_FIELD_NAMES.has(field.name)) continue;
      if (field.defaultValue !== undefined) defaults[field.name] = field.defaultValue;
      else if (field.type === "inputSelect") {
        for (const [url, region] of baseUrlRegionMaps[field.name] ?? []) {
          if (region === "default") defaults[field.name] = url;
        }
      }
    }
    return defaults;
  }, [initialValues, config.fields, baseUrlRegionMaps]);
  return { fields, defaultValues, baseUrlRegionMaps };
}
