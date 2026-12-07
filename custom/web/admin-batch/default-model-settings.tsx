/*
 * Copyright 2026 The InfiniFlow Authors. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0.
 * http://www.apache.org/licenses/LICENSE-2.0
 */

import { useMemo, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleQuestionMark } from 'lucide-react';
import { buildModelTree } from '@/components/model-tree-select';
import { TreeSelect } from '@/components/tree-select';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { FieldToModelType } from '@/constants/llm';
import type { IAddedModel } from '@/interfaces/database/llm';

interface DefaultModelField {
  id: string;
  label: string;
  tooltip: string;
}

const ModelFields: DefaultModelField[] = [
  { id: 'llm_id', label: 'chatModel', tooltip: 'chatModelTip' },
  { id: 'embd_id', label: 'embeddingModel', tooltip: 'embeddingModelTip' },
  { id: 'img2txt_id', label: 'img2txtModel', tooltip: 'img2txtModelTip' },
  { id: 'asr_id', label: 'sequence2txtModel', tooltip: 'sequence2txtModelTip' },
  { id: 'rerank_id', label: 'rerankModel', tooltip: 'rerankModelTip' },
  { id: 'tts_id', label: 'ttsModel', tooltip: 'ttsModelTip' },
  { id: 'decision_id', label: 'decisionModel', tooltip: 'decisionModelTip' },
];

interface SettingsProps {
  models: IAddedModel[];
  value: Record<string, string>;
  onChange: (modelType: string, value: string) => void;
  description: string;
  disabled?: boolean;
}

function ModelField({
  field,
  models,
  value,
  onChange,
  disabled,
}: Pick<SettingsProps, 'models' | 'onChange' | 'disabled'> & {
  field: DefaultModelField;
  value: string;
}): ReactElement {
  const { t } = useTranslation();
  const modelType = FieldToModelType[field.id] ?? 'ocr';
  const label = t(
    field.id === 'ocr_id' ? 'adminBatch:defaultOCR' : `setting.${field.label}`,
  );
  const types = useMemo(() => [modelType], [modelType]);
  const tree = useMemo(() => buildModelTree(models, types), [models, types]);
  const change = (next: string): void => onChange(modelType, next);
  return (
    <div
      className="flex min-w-0 items-center gap-3"
      data-testid={`batch-default-${field.id}`}
    >
      <label className="block w-1/4 max-w-[150px] shrink-0 break-words text-sm font-normal text-text-secondary">
        {label}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="auto"
              aria-label={label}
            >
              <CircleQuestionMark
                size={12}
                className="ml-1 text-text-secondary"
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {t(
              field.id === 'ocr_id'
                ? 'adminBatch:defaultOCRHint'
                : `setting.${field.tooltip}`,
            )}
          </TooltipContent>
        </Tooltip>
      </label>
      <div className="min-w-0 flex-1">
        <TreeSelect
          data={tree}
          value={value}
          onChange={change}
          disabled={disabled}
          placeholder={t('adminBatch:keep')}
          showSearch
          allowClear
          defaultExpandAll
          testId={`batch-default-select-${field.id}`}
        />
      </div>
    </div>
  );
}

// Copy the personal settings form; admin choices remain a draft until batch confirmation.
// 复制个人设置的默认模型表单，管理员选择仅在确认批量任务后生效。
export function DefaultModelSettings({
  models,
  value,
  onChange,
  description,
  disabled,
}: SettingsProps): ReactElement {
  const { t } = useTranslation();
  const fields =
    models.some((model) => model.model_type.includes('ocr')) || value.ocr
      ? [...ModelFields, { id: 'ocr_id', label: 'ocr', tooltip: 'ocr' }]
      : ModelFields;
  return (
    <article className="w-full min-w-0 rounded-lg">
      <header className="px-6 py-5 sm:px-10">
        <h2 className="text-2xl font-medium text-text-primary">
          {t('setting.systemModelSettings')}
        </h2>
        <p className="mt-1 break-words text-sm text-text-secondary">
          {description}
        </p>
      </header>
      <div className="max-h-[70vh] space-y-6 overflow-y-auto px-6 py-6 sm:px-10">
        {fields.map((field) => (
          <ModelField
            key={field.id}
            field={field}
            models={models}
            value={value[FieldToModelType[field.id] ?? 'ocr'] ?? ''}
            onChange={onChange}
            disabled={disabled}
          />
        ))}
      </div>
    </article>
  );
}
