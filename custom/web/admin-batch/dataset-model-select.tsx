import { type ReactElement } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  SelectWithSearch,
  type SelectWithSearchFlagOptionType,
} from '@/components/originui/select-with-search';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  BatchKeys,
  BatchService,
  type BatchTarget,
  type DatasetModelType,
  type ModelReference,
} from './service';

function SearchField({
  label,
  value,
  options,
  onChange,
  disabled,
  testId,
}: {
  label: string;
  value: string;
  options: SelectWithSearchFlagOptionType[];
  onChange: (value: string) => void;
  disabled: boolean;
  testId: string;
}): ReactElement {
  return (
    <div className="min-w-0 space-y-2" role="group" aria-label={label}>
      <Label>{label}</Label>
      <SelectWithSearch
        value={value}
        options={options}
        onChange={onChange}
        disabled={disabled}
        alwaysShowSearch
        allowClear
        testId={testId}
        triggerClassName="min-w-0"
        placeholder={label}
      />
    </div>
  );
}

function nameOption(name: string): SelectWithSearchFlagOptionType {
  return {
    value: name,
    keywords: [name],
    label: (
      <span className="block max-w-[min(32rem,70vw)] truncate" title={name}>
        {name}
      </span>
    ),
  };
}

// Query saved models only when the corresponding dataset field is displayed.
// 仅在显示对应配置项时查询已配置模型，按供应商、实例、模型三级联动选择。
export function DatasetModelSelect({
  targets,
  modelType,
  value,
  onChange,
  disabled,
}: {
  targets: BatchTarget[];
  modelType: DatasetModelType;
  value: ModelReference;
  onChange: (value: ModelReference) => void;
  disabled: boolean;
}): ReactElement {
  const { t } = useTranslation('adminBatch');
  const query = useQuery({
    queryKey: BatchKeys.datasetModels(targets, modelType),
    queryFn: ({ signal }) =>
      BatchService.datasetModels(targets, modelType, signal),
    retry: false,
    staleTime: 0,
  });
  const models = query.data?.models ?? [];
  const providers = [...new Set(models.map((model) => model.provider))];
  const instances = [
    ...new Set(
      models
        .filter((model) => model.provider === value.provider)
        .map((model) => model.instance),
    ),
  ];
  const names = models.filter(
    (model) =>
      model.provider === value.provider && model.instance === value.instance,
  );
  const selected = names.find((model) => model.name === value.name);
  const total = query.data?.total_datasets ?? targets.length;
  const busy = disabled || query.isPending || query.isError;
  const changeProvider = (provider: string): void =>
    onChange({ provider, instance: '', name: '' });
  const changeInstance = (instance: string): void =>
    onChange({ ...value, instance, name: '' });
  const changeName = (name: string): void => onChange({ ...value, name });
  const refresh = (): void => {
    void query.refetch();
  };
  return (
    <div
      className="min-w-0 space-y-3"
      data-testid={`dataset-model-${modelType}`}
    >
      <div className="grid min-w-0 gap-4 sm:grid-cols-3">
        <SearchField
          label={t('provider')}
          value={value.provider}
          options={providers.map(nameOption)}
          onChange={changeProvider}
          disabled={busy}
          testId={`${modelType}-provider`}
        />
        <SearchField
          label={t('instance')}
          value={value.instance}
          options={instances.map(nameOption)}
          onChange={changeInstance}
          disabled={busy || !value.provider}
          testId={`${modelType}-instance`}
        />
        <SearchField
          label={t('modelName')}
          value={value.name}
          options={names.map((model) => ({
            ...nameOption(model.name),
            description: t('modelCoverage', {
              count: model.dataset_count,
              total,
            }),
          }))}
          onChange={changeName}
          disabled={busy || !value.instance}
          testId={`${modelType}-model`}
        />
      </div>
      {query.isPending && <p role="status">{t('loading')}</p>}
      {query.isError && (
        <p role="alert" className="break-words">
          {t('configuredModelsError')}
        </p>
      )}
      {query.isSuccess && models.length === 0 && (
        <p role="status" className="break-words">
          {t('noConfiguredModels')}
        </p>
      )}
      {query.isSuccess && value.name && !selected && (
        <p role="alert">{t('configuredModelMissing')}</p>
      )}
      {selected && (
        <p
          className="break-words text-sm text-text-secondary"
          role={selected.dataset_count < total ? 'alert' : 'status'}
        >
          {t('modelCoverage', { count: selected.dataset_count, total })}
          {selected.dataset_count < total && ` ${t('partialModelHint')}`}
        </p>
      )}
      <Button
        type="button"
        variant="ghost"
        disabled={disabled || query.isFetching}
        onClick={refresh}
      >
        {t('refreshConfiguredModels')}
      </Button>
    </div>
  );
}
