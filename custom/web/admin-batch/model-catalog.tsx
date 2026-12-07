import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RefreshCcw,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { DynamicFormRef } from '@/components/dynamic-form';
import type { IProviderModelItem } from '@/interfaces/request/llm';
import { modelNameKey } from '@/utils/llm-util';
import { BatchService, type ModelConnection } from './service';

interface Verification {
  model: string;
  status: 'loading' | 'success' | 'error';
  message?: string;
}
interface CatalogProps {
  provider: string;
  form: RefObject<DynamicFormRef | null>;
  getConnection: () => ModelConnection;
  selected: IProviderModelItem[];
  onSelect: (model: IProviderModelItem) => void;
  onRemove: (name: string) => void;
  onEdit: (model: IProviderModelItem) => void;
  onAddCustom: () => void;
}

function ModelRow({
  model,
  selected,
  verification,
  disabled,
  onSelect,
  onRemove,
  onEdit,
  onVerify,
}: {
  model: IProviderModelItem;
  selected: boolean;
  verification?: Verification;
  disabled: boolean;
  onSelect: CatalogProps['onSelect'];
  onRemove: CatalogProps['onRemove'];
  onEdit: CatalogProps['onEdit'];
  onVerify: (model: IProviderModelItem) => Promise<void>;
}): ReactElement {
  const { t } = useTranslation('adminBatch');
  const toggle = (): void =>
    selected ? onRemove(model.name) : onSelect(model);
  const edit = (): void => onEdit(model);
  const verify = (): void => {
    void onVerify(model);
  };
  const label = t('testModel', { name: model.name });
  const result =
    verification?.model === JSON.stringify(model) ? verification : undefined;
  return (
    <li
      className="group flex min-w-0 items-center justify-between gap-3 border-b border-border-button p-3 last:border-b-0 hover:bg-bg-input"
      data-testid={`models-row-${model.name}`}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={model.name}>
          {model.name}
        </p>
        <div className="flex flex-wrap items-center gap-1 text-xs text-text-secondary">
          {model.model_types.map((type) => (
            <span key={type} className="rounded-md bg-bg-card px-1.5 py-0.5">
              {type}
            </span>
          ))}
          <span>{model.max_tokens} tokens</span>
        </div>
        {result?.message && (
          <p
            role="alert"
            className="mt-1 break-words text-xs text-state-warning"
          >
            {result.message}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={edit}
          aria-label={t('editModel')}
          title={t('editModel')}
        >
          <Pencil className="size-3" />
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={verify}
              disabled={result?.status === 'loading'}
              aria-label={label}
            >
              {result?.status === 'loading' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : result?.status === 'success' ? (
                <Check className="size-4 text-state-success" />
              ) : result?.status === 'error' ? (
                <TriangleAlert className="size-4 text-state-warning" />
              ) : (
                <RefreshCcw className="size-3" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {result?.status === 'success' ? t('connectionSuccess') : label}
          </TooltipContent>
        </Tooltip>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={toggle}
          disabled={disabled && !selected}
          aria-label={t(selected ? 'unselectModel' : 'selectModel', {
            name: model.name,
          })}
          aria-pressed={selected}
        >
          {selected ? (
            <Minus className="size-4" />
          ) : (
            <Plus className="size-4" />
          )}
        </Button>
      </div>
    </li>
  );
}

// Use the settings page's catalog/list/verify layout with an unsaved admin draft.
// 沿用模型设置页的目录、刷新和测试布局，所有操作使用未保存的管理员表单。
export function ModelCatalog({
  provider,
  form,
  getConnection,
  selected,
  onSelect,
  onRemove,
  onEdit,
  onAddCustom,
}: CatalogProps): ReactElement {
  const { t } = useTranslation('adminBatch');
  const [catalog, setCatalog] = useState<IProviderModelItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [checks, setChecks] = useState<Record<string, Verification>>({});
  const [testing, setTesting] = useState(false);
  const catalogRequest = useRef<AbortController>();
  const verificationRequests = useRef(new Set<AbortController>());
  const generation = useRef(0);
  const connectionKey = useRef('');
  const getCurrentConnection = useRef(getConnection);
  getCurrentConnection.current = getConnection;
  const invalidateChecks = useCallback((): void => {
    generation.current++;
    verificationRequests.current.forEach((request) => request.abort());
  }, []);

  const load = useCallback(
    async (connection: ModelConnection): Promise<void> => {
      catalogRequest.current?.abort();
      const controller = new AbortController();
      catalogRequest.current = controller;
      setLoading(true);
      setError('');
      try {
        const result = await BatchService.models(
          provider,
          connection,
          controller.signal,
        );
        if (!controller.signal.aborted) setCatalog(result);
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : t('error'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [provider, t],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;
    const update = (): void => {
      const connection = getCurrentConnection.current();
      const key = JSON.stringify(connection);
      if (key === connectionKey.current) return;
      connectionKey.current = key;
      invalidateChecks();
      catalogRequest.current?.abort();
      setChecks({});
      setTesting(false);
      setLoading(false);
      setError('');
      clearTimeout(timer);
      // Keep credentials in component memory, outside query keys and URL parameters.
      // 凭据仅保留在组件内存中，不放入查询缓存键或 URL 参数。
      if (connection.base_url || connection.api_key) {
        timer = setTimeout(async () => {
          const valid = await form.current?.trigger();
          if (!disposed && key === connectionKey.current && valid)
            void load(connection);
        }, 1000);
      }
    };
    update();
    void load({});
    const unsubscribe = form.current?.watchDirty(update);
    return () => {
      disposed = true;
      clearTimeout(timer);
      unsubscribe?.();
      catalogRequest.current?.abort();
      invalidateChecks();
    };
  }, [form, load, invalidateChecks]);

  const refresh = async (): Promise<void> => {
    if (await form.current?.trigger())
      await load(getCurrentConnection.current());
  };
  const verify = async (model: IProviderModelItem): Promise<void> => {
    if (!(await form.current?.trigger())) return;
    const version = generation.current;
    const controller = new AbortController();
    verificationRequests.current.add(controller);
    const key = modelNameKey(model.name);
    setChecks((current) => ({
      ...current,
      [key]: { model: JSON.stringify(model), status: 'loading' },
    }));
    try {
      await BatchService.verify(
        provider,
        getCurrentConnection.current(),
        model,
        controller.signal,
      );
      if (!controller.signal.aborted && version === generation.current)
        setChecks((current) => ({
          ...current,
          [key]: { model: JSON.stringify(model), status: 'success' },
        }));
    } catch (cause) {
      if (!controller.signal.aborted && version === generation.current)
        setChecks((current) => ({
          ...current,
          [key]: {
            model: JSON.stringify(model),
            status: 'error',
            message: cause instanceof Error ? cause.message : t('error'),
          },
        }));
    } finally {
      verificationRequests.current.delete(controller);
    }
  };
  const union = new Map(
    catalog.map((model) => [modelNameKey(model.name), model]),
  );
  selected.forEach((model) => union.set(modelNameKey(model.name), model));
  const models = [...union.values()];
  const selectedNames = new Set(
    selected.map((model) => modelNameKey(model.name)),
  );
  const filtered = models.filter(
    (model) =>
      model.name.toLowerCase().includes(search.trim().toLowerCase()) &&
      (!type || model.model_types.includes(type)),
  );
  const changeSearch = (event: ChangeEvent<HTMLInputElement>): void =>
    setSearch(event.target.value);
  const changeType = (value: string): void =>
    setType(value === '__all' ? '' : value);
  const allSelected =
    filtered.length > 0 &&
    filtered.every((model) => selectedNames.has(modelNameKey(model.name)));
  const missing = filtered.filter(
    (model) => !selectedNames.has(modelNameKey(model.name)),
  );
  const toggleAll = (): void => {
    if (allSelected) filtered.forEach((model) => onRemove(model.name));
    else if (selected.length + missing.length <= 100) missing.forEach(onSelect);
  };
  const testSelected = async (): Promise<void> => {
    const version = generation.current;
    setTesting(true);
    try {
      for (const model of selected) {
        if (generation.current !== version) break;
        await verify(model);
      }
    } finally {
      if (generation.current === version) setTesting(false);
    }
  };
  return (
    <div className="min-w-0 space-y-3" data-testid="models-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{t('catalogModels')}</span>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={loading}
          >
            {loading && <Loader2 className="mr-1 size-3 animate-spin" />}
            {t('loadModels')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onAddCustom}
            disabled={selected.length >= 100}
          >
            <Plus className="mr-1 size-3" />
            {t('addModel')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={testSelected}
            disabled={testing || !selected.length}
          >
            <ShieldCheck className="mr-1 size-3" />
            {t(testing ? 'testing' : 'testSelected')}
          </Button>
        </div>
      </div>
      <div className="min-w-0 space-y-3 rounded-sm border border-border-button p-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={changeSearch}
            placeholder={t('searchModels')}
            rootClassName="min-w-0 flex-1"
          />
          <Select value={type || '__all'} onValueChange={changeType}>
            <SelectTrigger aria-label={t('modelType')} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">{t('allModelTypes')}</SelectItem>
              {[...new Set(models.flatMap((model) => model.model_types))]
                .sort()
                .map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {kind}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleAll}
            disabled={
              !filtered.length ||
              (!allSelected && selected.length + missing.length > 100)
            }
          >
            {t(allSelected ? 'unselectAll' : 'selectAll')}
          </Button>
        </div>
        <p className="text-xs text-text-secondary">
          {t('catalogSelection', {
            count: selected.length,
            total: models.length,
          })}
        </p>
        {error && (
          <p role="alert" className="break-words text-sm text-state-warning">
            {error}
          </p>
        )}
        <div className="max-h-80 overflow-auto rounded-lg border border-border-button bg-bg-card">
          {!filtered.length ? (
            <p className="p-6 text-center text-sm text-text-secondary">
              {t(loading ? 'loading' : 'emptyModels')}
            </p>
          ) : (
            <ul>
              {filtered.map((model) => (
                <ModelRow
                  key={modelNameKey(model.name)}
                  model={model}
                  selected={selectedNames.has(modelNameKey(model.name))}
                  verification={checks[modelNameKey(model.name)]}
                  disabled={selected.length >= 100}
                  onSelect={onSelect}
                  onRemove={onRemove}
                  onEdit={onEdit}
                  onVerify={verify}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
