import { useState, type ReactElement } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  BatchService,
  BatchKeys,
  type BatchKind,
  type BatchTarget,
  type BatchInput,
  type BatchPreview,
  type ModelDistribution,
  type DatasetDistribution,
} from './service';
import { ModelForm } from './model-form';
import { DatasetForm } from './dataset-form';
import { BatchResults, BatchHistory, BatchProgress } from './results';
import './translations';

function BatchEditor({
  kind,
  targets,
  onCreated,
}: {
  kind: BatchKind;
  targets: BatchTarget[];
  onCreated: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation('adminBatch');
  const client = useQueryClient();
  const [input, setInput] = useState<BatchInput>();
  const [preview, setPreview] = useState<BatchPreview>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const prepare = async (
    config: Pick<BatchInput, 'models' | 'dataset'>,
  ): Promise<void> => {
    setPending(true);
    setError('');
    // Freeze selection and request ID before confirmation; retries cannot enqueue a duplicate job.
    // 确认前固化勾选和请求 ID，网络重试不会重复创建任务。
    const next: BatchInput = {
      request_id: crypto.randomUUID(),
      kind,
      targets,
      ...config,
    };
    try {
      const result = await BatchService.preview(next);
      setInput(next);
      setPreview(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('error'));
    } finally {
      setPending(false);
    }
  };
  const handleModels = (models: ModelDistribution): Promise<void> =>
    prepare({ models });
  const handleDatasets = (dataset: DatasetDistribution): Promise<void> =>
    prepare({ dataset });
  const handleBack = (): void => {
    setPreview(undefined);
    setError('');
  };
  const handleSubmit = async (): Promise<void> => {
    if (!input || pending) return;
    setPending(true);
    setError('');
    try {
      const job = await BatchService.create(input);
      await client.invalidateQueries({ queryKey: BatchKeys.all() });
      onCreated(job.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('error'));
    } finally {
      setPending(false);
    }
  };
  const ready = preview?.items.some((item) => item.status === 'pending');
  return (
    <div className="min-w-0 space-y-4">
      {error && (
        <p role="alert" className="break-words">
          {error}
        </p>
      )}
      {preview ? (
        <>
          <h3 className="font-medium">{t('previewTitle')}</h3>
          <p>
            {t('previewHint', {
              count: preview.items.length,
              documents: preview.documents,
            })}
          </p>
          {input?.dataset?.reparse && (
            <p className="rounded-md border border-border-button p-3 text-sm">
              {t('reparseHint')}
            </p>
          )}
          <BatchResults items={preview.items} />
          {!ready && <p role="alert">{t('noReady')}</p>}
          <div className="flex gap-3">
            <Button variant="outline" disabled={pending} onClick={handleBack}>
              {t('back')}
            </Button>
            <Button disabled={pending || !ready} onClick={handleSubmit}>
              {t(pending ? 'loading' : 'confirm')}
            </Button>
          </div>
        </>
      ) : kind === 'models' ? (
        <ModelForm
          initial={input?.models}
          pending={pending}
          onPreview={handleModels}
        />
      ) : (
        <DatasetForm
          targets={targets}
          initial={input?.dataset}
          pending={pending}
          onPreview={handleDatasets}
        />
      )}
    </div>
  );
}

export function BatchActions({
  kind,
  targets,
  onClear,
}: {
  kind: BatchKind;
  targets: BatchTarget[];
  onClear: () => void;
}): ReactElement {
  const { t } = useTranslation('adminBatch');
  const [view, setView] = useState<'edit' | 'history' | 'progress' | null>(
    null,
  );
  const [jobID, setJobID] = useState('');
  const [selected, setSelected] = useState<BatchTarget[]>([]);
  const handleOpen = (): void => {
    setSelected(targets);
    setView('edit');
  };
  const handleHistory = (): void => setView('history');
  const handleSelect = (id: string): void => {
    setJobID(id);
    setView('progress');
  };
  const handleOpenChange = (open: boolean): void => {
    if (!open) {
      setView(null);
      setSelected([]);
    }
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-text-secondary">
          {t('selected', { count: targets.length })}
        </span>
        <Button
          variant="outline"
          disabled={targets.length === 0 || targets.length > 1000}
          onClick={handleOpen}
        >
          {t(kind)}
        </Button>
        <Button variant="outline" onClick={handleHistory}>
          {t('history')}
        </Button>
        {targets.length > 0 && (
          <Button variant="ghost" onClick={onClear}>
            {t('clear')}
          </Button>
        )}
      </div>
      <Dialog open={view !== null} onOpenChange={handleOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t(view === 'edit' ? kind : 'history')}</DialogTitle>
            <DialogDescription>
              {t(view === 'edit' ? 'selectionHint' : 'jobHint')}
            </DialogDescription>
          </DialogHeader>
          {view === 'edit' && (
            <BatchEditor
              kind={kind}
              targets={selected}
              onCreated={handleSelect}
            />
          )}
          {view === 'history' && <BatchHistory onSelect={handleSelect} />}
          {view === 'progress' && <BatchProgress key={jobID} id={jobID} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
