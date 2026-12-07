import { useMemo, useRef, useState, type ReactElement } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DynamicForm, type DynamicFormRef } from '@/components/dynamic-form';
import { Button } from '@/components/ui/button';
import { ProviderSidebar } from './model-config/layout/sidebar';
import { ProviderHeaderBar } from './model-config/layout/provider-header-bar';
import { useProviderFields } from './model-config/provider-schema/hooks/use-provider-fields';
import { AddCustomModelDialog } from './model-config/instance-card/add-custom-model-dialog';
import {
  useCustomModelFields,
  SOMARK_FEATURE_OPTIONS,
} from './model-config/instance-card/use-custom-model-fields';
import { LLMFactory } from '@/constants/llm';
import type { IProviderModelItem } from '@/interfaces/request/llm';
import { modelNameKey } from '@/utils/llm-util';
import { ToggleField } from './fields';
import { DefaultModelSettings } from './default-model-settings';
import type { IAddedModel } from '@/interfaces/database/llm';
import {
  BatchKeys,
  BatchService,
  type BatchProvider,
  type ModelConnection,
  type ModelDistribution,
} from './service';
import { ModelCatalog } from './model-catalog';
import { modelDistribution, providerDraft } from './model-payload';

interface FormProps {
  initial?: ModelDistribution;
  pending: boolean;
  onPreview: (models: ModelDistribution) => Promise<void>;
}
const EmptyProviders: BatchProvider[] = [];

function ProviderDraftForm({
  provider,
  initial,
  pending,
  onPreview,
  showDefaults,
  onEditProvider,
}: FormProps & {
  provider: BatchProvider;
  showDefaults: boolean;
  onEditProvider: () => void;
}): ReactElement {
  const { t } = useTranslation('adminBatch');
  const form = useRef<DynamicFormRef>(null);
  const [overwrite, setOverwrite] = useState(initial?.overwrite ?? false);
  const [defaults, setDefaults] = useState<Record<string, string>>(
    initial?.defaults ?? {},
  );
  const [models, setModels] = useState<IProviderModelItem[]>(
    () =>
      initial?.models.map((model) => ({
        name: model.model_name,
        model_types: model.model_type,
        max_tokens: model.max_tokens,
        extra: model.extra,
        features: model.extra?.is_tools ? ['is_tools'] : [],
      })) ?? [],
  );
  const [editor, setEditor] = useState<{ model?: IProviderModelItem } | null>(
    null,
  );
  const [error, setError] = useState(false);
  const baseUrlOptions = useMemo(
    () =>
      Object.entries(provider.url ?? {})
        .filter((entry): entry is [string, string] => !!entry[1])
        .map(([regionKey, url]) => ({
          label: regionKey,
          value: url,
          regionKey,
        })),
    [provider.url],
  );
  const seed = useMemo(() => providerDraft(initial), [initial]);
  const { fields, defaultValues, baseUrlRegionMaps } = useProviderFields({
    llmFactory: provider.name,
    initialValues: seed,
    baseUrlOptions,
    urlHint: provider.url_hint,
  });
  const initialValues = useMemo(
    () => ({
      ...defaultValues,
      instance_name: initial?.instance ?? 'platform',
    }),
    [defaultValues, initial?.instance],
  );
  const sharedModelFields = useCustomModelFields(provider.name);
  const modelFields = useMemo(
    () =>
      sharedModelFields.map((field) =>
        field.name === 'model_types' ? { ...field, required: true } : field,
      ),
    [sharedModelFields],
  );
  const defaultOptions = useMemo<IAddedModel[]>(
    () =>
      models.map((model) => ({
        model_id: model.name,
        name: model.name,
        model_type: model.model_types,
        provider_id: provider.name,
        provider_name: provider.name,
        instance_id: 'draft',
        instance_name: t('currentDistribution'),
      })),
    [models, provider.name, t],
  );
  const existingNames = models
    .filter((model) => model.name !== editor?.model?.name)
    .map((model) => model.name);
  // Restore provider-specific switches from model extras before editing.
  // 编辑前从模型 extra 恢复供应商专属开关，避免再次保存时关闭已有能力。
  const editValues = useMemo(() => {
    const model = editor?.model;
    if (!model) return undefined;
    const providerFeatures =
      provider.name === LLMFactory.SoMark
        ? SOMARK_FEATURE_OPTIONS.filter(
            (option) => model.extra?.[option.value] === true,
          ).map((option) => option.value)
        : [];
    return {
      ...model,
      ...model.extra,
      features: [...(model.features ?? []), ...providerFeatures],
    };
  }, [editor, provider.name]);
  const connection = (): ModelConnection => {
    const input = modelDistribution(
      provider.name,
      form.current?.getFilteredValues() ?? {},
      [],
      {},
      false,
      baseUrlRegionMaps.base_url ?? new Map(),
    );
    return {
      api_key: input.api_key,
      base_url: input.base_url,
      region: input.region,
    };
  };
  const select = (model: IProviderModelItem): void => {
    setModels((current) =>
      current.some(
        (item) => modelNameKey(item.name) === modelNameKey(model.name),
      ) || current.length >= 100
        ? current
        : [...current, model],
    );
  };
  const add = (): void => setEditor({});
  const edit = (model: IProviderModelItem): void => setEditor({ model });
  const closeEditor = (open: boolean): void => {
    if (!open) setEditor(null);
  };
  const remove = (name: string): void => {
    setModels((current) => current.filter((model) => model.name !== name));
    setDefaults((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([, model]) => model !== name),
      ),
    );
  };
  const changeDefault = (type: string, value: string): void =>
    setDefaults((current) => {
      const next = { ...current };
      if (!value) delete next[type];
      else next[type] = value;
      return next;
    });
  const saveModel = (model: IProviderModelItem): void => {
    if (model.model_types.length === 0) {
      setError(true);
      return;
    }
    const previous = editor?.model?.name;
    setModels((current) =>
      previous && current.some((item) => item.name === previous)
        ? current.map((item) => (item.name === previous ? model : item))
        : current.length < 100
          ? [...current, model]
          : current,
    );
    setDefaults((current) =>
      Object.fromEntries(
        Object.entries(current).flatMap(([type, name]) =>
          name !== previous
            ? [[type, name]]
            : model.model_types.includes(type)
              ? [[type, model.name]]
              : [],
        ),
      ),
    );
    setError(false);
    setEditor(null);
  };
  const preview = async (): Promise<void> => {
    const currentForm = form.current;
    if (!currentForm || !(await currentForm.trigger())) {
      onEditProvider();
      return;
    }
    if (!models.length) {
      setError(true);
      return;
    }
    setError(false);
    await onPreview(
      modelDistribution(
        provider.name,
        currentForm.getFilteredValues(),
        models,
        defaults,
        overwrite,
        baseUrlRegionMaps.base_url ?? new Map(),
      ),
    );
  };
  return (
    <fieldset disabled={pending} className="min-w-0 space-y-5">
      {showDefaults && (
        <DefaultModelSettings
          models={defaultOptions}
          value={defaults}
          onChange={changeDefault}
          description={t('defaultModelsHint')}
          disabled={pending}
        />
      )}
      <div hidden={showDefaults}>
        <ProviderHeaderBar providerName={provider.name} />
        <div className="space-y-5 p-4">
          <DynamicForm.Root
            ref={form}
            fields={fields}
            defaultValues={initialValues}
            onSubmit={preview}
            labelClassName="font-normal"
          />
          <ModelCatalog
            provider={provider.name}
            form={form}
            getConnection={connection}
            selected={models}
            onSelect={select}
            onRemove={remove}
            onEdit={edit}
            onAddCustom={add}
          />
        </div>
      </div>
      <div className="space-y-5 p-4">
        <ToggleField
          label={t('overwrite')}
          checked={overwrite}
          onChange={setOverwrite}
        />
        <p className="text-sm text-text-secondary">{t('mergeHint')}</p>
        {error && <p role="alert">{t('modelsRequired')}</p>}
        {showDefaults && (
          <Button
            type="button"
            variant="outline"
            className="mr-3"
            onClick={onEditProvider}
          >
            {t('editProvider')}
          </Button>
        )}
        <Button type="button" onClick={preview}>
          {t(pending ? 'loading' : 'preview')}
        </Button>
      </div>
      {editor && (
        <AddCustomModelDialog
          open
          onOpenChange={closeEditor}
          title={t(editor.model ? 'editModel' : 'addModel')}
          fields={modelFields}
          existingNames={existingNames}
          defaultValues={editValues}
          onSubmit={saveModel}
          submitText={t('saveModel')}
          cancelText={t('cancel')}
          providerFeatureKeys={
            provider.name === LLMFactory.SoMark
              ? SOMARK_FEATURE_OPTIONS.map((option) => option.value)
              : undefined
          }
        />
      )}
    </fieldset>
  );
}

export function ModelForm({
  initial,
  pending,
  onPreview,
}: FormProps): ReactElement {
  const { t } = useTranslation('adminBatch');
  const [selected, setSelected] = useState(
    initial?.provider ?? 'OpenAI-API-Compatible',
  );
  const [showDefaults, setShowDefaults] = useState(
    Object.keys(initial?.defaults ?? {}).length > 0,
  );
  const editProvider = (): void => setShowDefaults(false);
  const selectView = (value: string): void => {
    setShowDefaults(value === 'default');
    if (value !== 'default') setSelected(value);
  };
  const query = useQuery({
    queryKey: BatchKeys.providers(),
    queryFn: BatchService.providers,
    staleTime: 60000,
    retry: false,
  });
  const providers = query.data ?? EmptyProviders;
  const provider = providers.find((item) => item.name === selected);
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">{t('userHint')}</p>
      {query.isError && <p role="alert">{t('error')}</p>}
      <div className="grid min-w-0 gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
        <div className="min-w-0 max-h-[65vh] overflow-y-auto rounded-md border border-border-button px-3">
          <ProviderSidebar
            selection={showDefaults ? 'default' : selected}
            onSelect={selectView}
            providers={providers}
          />
        </div>
        <div className="min-w-0 rounded-md border border-border-button">
          {provider ? (
            <ProviderDraftForm
              key={provider.name}
              provider={provider}
              showDefaults={showDefaults}
              onEditProvider={editProvider}
              initial={
                initial?.provider === provider.name ? initial : undefined
              }
              pending={pending}
              onPreview={onPreview}
            />
          ) : (
            <p className="p-4">
              {t(query.isPending ? 'loading' : 'chooseProvider')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
