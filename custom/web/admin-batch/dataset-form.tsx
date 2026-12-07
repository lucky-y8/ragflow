import { useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { TextField, ChoiceField, ToggleField } from './fields';
import { DatasetModelSelect } from './dataset-model-select';
import type {
  BatchTarget,
  DatasetDistribution,
  ModelReference,
} from './service';

const EmptyModel: ModelReference = {
  provider: '',
  instance: '',
  name: '',
};
export function DatasetForm({
  targets,
  initial,
  pending,
  onPreview,
}: {
  targets: BatchTarget[];
  initial?: DatasetDistribution;
  pending: boolean;
  onPreview: (dataset: DatasetDistribution) => Promise<void>;
}): ReactElement {
  const { t } = useTranslation('adminBatch');
  const [changeEmbedding, setChangeEmbedding] = useState(!!initial?.embedding);
  const [embedding, setEmbedding] = useState(initial?.embedding ?? EmptyModel);
  const [ocr, setOCR] = useState(initial?.ocr ?? EmptyModel);
  const [error, setError] = useState(false);
  const [parser, setParser] = useState(initial?.parser_id ?? '');
  const [pdfMethod, setPDFMethod] = useState(
    initial?.ocr ? 'external' : (initial?.pdf_method ?? 'keep'),
  );
  const [chunkSize, setChunkSize] = useState(
    initial?.chunk_size === undefined ? '' : String(initial.chunk_size),
  );
  const [overlap, setOverlap] = useState(
    initial?.overlap === undefined ? '' : String(initial.overlap),
  );
  const [sync, setSync] = useState(initial?.sync_documents ?? true);
  const [reparse, setReparse] = useState(initial?.reparse ?? false);
  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    if (
      (changeEmbedding && !embedding.name) ||
      (pdfMethod === 'external' && !ocr.name)
    ) {
      setError(true);
      return;
    }
    setError(false);
    const config: DatasetDistribution = { sync_documents: sync, reparse };
    if (changeEmbedding) config.embedding = embedding;
    if (pdfMethod === 'external') config.ocr = ocr;
    else if (pdfMethod !== 'keep') config.pdf_method = pdfMethod;
    if (parser.trim()) config.parser_id = parser.trim();
    if (chunkSize !== '') config.chunk_size = Number(chunkSize);
    if (overlap !== '') config.overlap = Number(overlap);
    await onPreview(config);
  };
  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={pending} className="space-y-5">
        <ToggleField
          label={t('embedding')}
          checked={changeEmbedding}
          onChange={setChangeEmbedding}
        />
        {changeEmbedding && (
          <>
            <DatasetModelSelect
              targets={targets}
              modelType="embedding"
              value={embedding}
              onChange={setEmbedding}
              disabled={pending}
            />
            <p className="text-sm text-text-secondary">{t('modelHint')}</p>
            <p className="text-sm text-text-secondary">{t('embeddingHint')}</p>
          </>
        )}
        <TextField label={t('parser')} value={parser} onChange={setParser} />
        <p className="text-sm text-text-secondary">{t('parserHint')}</p>
        <ChoiceField
          label={t('pdf')}
          value={pdfMethod}
          onChange={setPDFMethod}
          options={[
            { value: 'keep', label: t('keep') },
            { value: 'DeepDOC', label: t('deepdoc') },
            { value: 'Plain Text', label: t('plain') },
            { value: 'external', label: t('external') },
          ]}
        />
        {pdfMethod === 'external' && (
          <>
            <DatasetModelSelect
              targets={targets}
              modelType="ocr"
              value={ocr}
              onChange={setOCR}
              disabled={pending}
            />
            <p className="text-sm text-text-secondary">{t('modelHint')}</p>
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('chunkSize')}
            type="number"
            min={1}
            max={8192}
            value={chunkSize}
            onChange={setChunkSize}
          />
          <TextField
            label={t('overlap')}
            type="number"
            min={0}
            max={90}
            value={overlap}
            onChange={setOverlap}
          />
        </div>
        <ToggleField label={t('sync')} checked={sync} onChange={setSync} />
        <ToggleField
          label={t('reparse')}
          checked={reparse}
          onChange={setReparse}
        />
        {reparse && (
          <p
            role="note"
            className="rounded-md border border-border-button p-3 text-sm"
          >
            {t('reparseHint')}
          </p>
        )}
        {error && <p role="alert">{t('selectConfiguredModel')}</p>}
        <Button type="submit">{t(pending ? 'loading' : 'preview')}</Button>
      </fieldset>
    </form>
  );
}
