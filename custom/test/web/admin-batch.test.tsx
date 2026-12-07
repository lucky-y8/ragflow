import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BatchActions } from '@custom/admin-batch';
import { BatchService } from '@custom/admin-batch/service';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  modelDistribution,
  providerDraft,
} from '@custom/admin-batch/model-payload';
import {
  useFetchAvailableProviders,
  useFetchAddedProviders,
} from '@/hooks/use-llm-request';
type BatchItem = import('@custom/admin-batch/service').BatchItem;
type BatchKind = import('@custom/admin-batch/service').BatchKind;
type BatchTarget = import('@custom/admin-batch/service').BatchTarget;

jest.mock('@/locales/config', () => {
  const i18n = require('i18next').createInstance();
  i18n.use(require('react-i18next').initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    initImmediate: false,
    resources: { en: require('@/locales/en').default },
  });
  return { __esModule: true, default: i18n };
});
jest.mock('@custom/admin-batch/service', () => {
  const actual = jest.requireActual('@custom/admin-batch/service');
  return {
    ...actual,
    BatchService: {
      providers: jest.fn(),
      datasetModels: jest.fn(),
      models: jest.fn(),
      verify: jest.fn(),
      preview: jest.fn(),
      create: jest.fn(),
      list: jest.fn(),
      detail: jest.fn(),
      retry: jest.fn(),
    },
  };
});
jest.mock('@/services/admin-service', () => ({ adminRequest: {} }));
jest.mock('@/components/svg-icon', () => ({
  __esModule: true,
  default: () => null,
  LlmIcon: () => null,
}));
jest.mock('@/hooks/use-llm-request', () => ({
  useFetchAvailableProviders: jest.fn(),
  useFetchAddedProviders: jest.fn(),
}));

// jsdom omits layout observers used by Radix controls.
// jsdom 未提供 Radix 控件依赖的布局观察器。
beforeAll(() => {
  global.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  Element.prototype.scrollIntoView = () => {};
});

const Item: BatchItem = {
  id: 1,
  kind: 'models',
  target_id: 'alice:alice',
  name: 'alice@example.test',
  user_id: 'alice',
  tenant_id: 'alice',
  dataset_id: '',
  status: 'pending',
  error: '',
  progress: 0,
};
function mount(kind: BatchKind, targets: BatchTarget[]): void {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <BatchActions kind={kind} targets={targets} onClear={jest.fn()} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(BatchService.datasetModels)
    .mockResolvedValue({ models: [], total_datasets: 1 });
  jest.mocked(BatchService.models).mockResolvedValue([]);
  jest.mocked(BatchService.verify).mockResolvedValue(undefined);
  Object.defineProperty(globalThis.crypto, 'randomUUID', {
    configurable: true,
    value: jest.fn(() => '00000000-0000-4000-8000-000000000001'),
  });
  jest.mocked(BatchService.providers).mockResolvedValue([
    {
      name: 'OpenAI-API-Compatible',
      model_types: ['chat', 'embedding'],
      url: {},
    },
  ]);
  jest
    .mocked(BatchService.preview)
    .mockResolvedValue({ items: [Item], documents: 0 });
  jest.mocked(BatchService.create).mockResolvedValue({
    id: 'batch-one',
    kind: 'models',
    status: 'pending',
    created_at: '2026-12-04T01:00:00Z',
  });
  jest.mocked(BatchService.detail).mockResolvedValue({
    job: {
      id: 'batch-one',
      kind: 'models',
      status: 'completed',
      created_at: '2026-12-04T01:00:00Z',
    },
    items: [{ ...Item, status: 'succeeded' }],
    counts: [{ status: 'succeeded', count: 1 }],
  });
});

test('requires selection and does not fetch job history before opening it', () => {
  mount('models', []);
  expect(
    screen.getByRole('button', { name: 'Distribute models' }),
  ).toBeDisabled();
  expect(BatchService.list).not.toHaveBeenCalled();
  expect(BatchService.providers).not.toHaveBeenCalled();
});

test('copies default model settings and keeps selections through preview and model removal', async () => {
  jest.mocked(BatchService.models).mockResolvedValue([
    {
      name: 'batch-chat',
      model_types: ['chat'],
      max_tokens: 4096,
      features: [],
    },
    {
      name: 'batch-embedding',
      model_types: ['embedding'],
      max_tokens: 8192,
      features: [],
    },
  ]);
  mount('models', [{ user_id: 'alice' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Distribute models' }));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Select batch-chat' }),
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Select batch-embedding' }),
  );
  fireEvent.change(screen.getByPlaceholderText('Please input your Base URL'), {
    target: { value: 'https://models.invalid/v1' },
  });
  fireEvent.click(screen.getByTestId('sidebar-default-models'));
  expect(
    screen.getByRole('heading', { name: 'Set default models' }),
  ).toBeVisible();
  expect(screen.getAllByTestId(/^batch-default-select-/)).toHaveLength(7);
  fireEvent.click(screen.getByTestId('batch-default-select-llm_id'));
  const popup = within(screen.getAllByRole('dialog').at(-1)!);
  expect(popup.queryByText('batch-embedding')).not.toBeInTheDocument();
  fireEvent.click(popup.getByText('batch-chat'));
  expect(BatchService.preview).not.toHaveBeenCalled();
  expect(BatchService.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Confirm batch scope');
  expect(
    jest.mocked(BatchService.preview).mock.calls[0][0].models?.defaults,
  ).toEqual({ chat: 'batch-chat' });
  fireEvent.click(screen.getByRole('button', { name: 'Back to edit' }));
  expect(
    await screen.findByTestId('batch-default-select-llm_id'),
  ).toHaveTextContent('batch-chat');
  fireEvent.click(
    screen.getByRole('button', { name: 'Back to provider settings' }),
  );
  expect(screen.getByPlaceholderText('Please input your Base URL')).toHaveValue(
    'https://models.invalid/v1',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Remove batch-chat' }));
  fireEvent.click(screen.getByTestId('sidebar-default-models'));
  expect(screen.getByTestId('batch-default-select-llm_id')).toHaveTextContent(
    'Keep current',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Confirm batch scope');
  expect(
    jest.mocked(BatchService.preview).mock.calls[1][0].models?.defaults,
  ).toEqual({});
});

test('self-hosted providers without predefined URLs allow manual endpoint entry', async () => {
  jest
    .mocked(BatchService.providers)
    .mockResolvedValue([
      { name: 'OpenAI-API-Compatible', model_types: ['chat'], url: null },
    ]);
  mount('models', [{ user_id: 'alice' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Distribute models' }));
  const endpoint = await screen.findByPlaceholderText(
    'Please input your Base URL',
  );
  fireEvent.change(endpoint, {
    target: { value: 'https://models.invalid/v1' },
  });
  expect(endpoint).toHaveValue('https://models.invalid/v1');
  expect(
    screen.getByRole('button', { name: 'Add model', exact: true }),
  ).toBeEnabled();
});

test('auto-loads models, refreshes draft credentials, verifies and previews selected models', async () => {
  const model = {
    name: 'discovered-chat',
    model_types: ['chat'],
    max_tokens: 4096,
    features: [],
  };
  jest.mocked(BatchService.models).mockResolvedValue([model]);
  mount('models', [{ user_id: 'alice' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Distribute models' }));
  expect(await screen.findByText('discovered-chat')).toBeInTheDocument();
  expect(BatchService.models).toHaveBeenCalledWith(
    'OpenAI-API-Compatible',
    {},
    expect.any(AbortSignal),
  );
  fireEvent.change(screen.getByPlaceholderText('Please enter the API Key'), {
    target: { value: 'draft-secret' },
  });
  fireEvent.change(screen.getByPlaceholderText('Please input your Base URL'), {
    target: { value: 'https://model.invalid/v1' },
  });
  await waitFor(
    () =>
      expect(BatchService.models).toHaveBeenCalledWith(
        'OpenAI-API-Compatible',
        expect.objectContaining({
          api_key: 'draft-secret',
          base_url: 'https://model.invalid/v1',
        }),
        expect.any(AbortSignal),
      ),
    { timeout: 2500 },
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Test connection: discovered-chat' }),
  );
  await waitFor(() =>
    expect(BatchService.verify).toHaveBeenCalledWith(
      'OpenAI-API-Compatible',
      expect.objectContaining({
        api_key: 'draft-secret',
        base_url: 'https://model.invalid/v1',
      }),
      model,
      expect.any(AbortSignal),
    ),
  );
  expect(BatchService.create).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole('button', { name: 'Select discovered-chat' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Confirm batch scope');
  expect(
    jest.mocked(BatchService.preview).mock.calls[0][0].models?.models,
  ).toEqual([
    expect.objectContaining({
      model_name: 'discovered-chat',
      model_type: ['chat'],
    }),
  ]);
  expect(BatchService.create).not.toHaveBeenCalled();
});

test('shows verification failure and clears it after changing connection settings', async () => {
  jest.mocked(BatchService.models).mockResolvedValue([
    {
      name: 'unit-chat',
      model_types: ['chat'],
      max_tokens: 4096,
      features: [],
    },
  ]);
  jest
    .mocked(BatchService.verify)
    .mockRejectedValueOnce(new Error('Authentication failed'));
  mount('models', [{ user_id: 'alice' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Distribute models' }));
  await screen.findByText('unit-chat');
  fireEvent.change(screen.getByPlaceholderText('Please enter the API Key'), {
    target: { value: 'invalid-key' },
  });
  fireEvent.change(screen.getByPlaceholderText('Please input your Base URL'), {
    target: { value: 'https://model.invalid/v1' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: 'Test connection: unit-chat' }),
  );
  expect(await screen.findByText('Authentication failed')).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText('Please enter the API Key'), {
    target: { value: 'corrected-key' },
  });
  expect(screen.queryByText('Authentication failed')).not.toBeInTheDocument();
});

test('previews selected users before sharing credentials and preserves the request ID on submission', async () => {
  mount('models', [{ user_id: 'alice' }, { user_id: 'bob' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Distribute models' }));
  fireEvent.change(
    await screen.findByPlaceholderText('Please enter the API Key'),
    {
      target: { value: 'shared-test-secret' },
    },
  );
  fireEvent.change(screen.getByPlaceholderText('Please input your Base URL'), {
    target: { value: 'https://models.invalid/v1' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: 'Add model', exact: true }),
  );
  fireEvent.change(screen.getByPlaceholderText('Model name'), {
    target: { value: 'unit-chat' },
  });
  fireEvent.click(document.querySelector('button[name="model_types"]')!);
  fireEvent.click(screen.getByRole('option', { name: /Chat/i }));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: 'Use model' }));
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Add model' }),
    ).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Confirm batch scope');
  expect(BatchService.create).not.toHaveBeenCalled();
  const input = jest.mocked(BatchService.preview).mock.calls[0][0];
  expect(input.targets).toEqual([{ user_id: 'alice' }, { user_id: 'bob' }]);
  expect(input.models).toMatchObject({
    api_key: 'shared-test-secret',
    base_url: 'https://models.invalid/v1',
    overwrite: false,
    defaults: {},
  });
  expect(useFetchAvailableProviders).not.toHaveBeenCalled();
  expect(useFetchAddedProviders).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Back to edit' }));
  expect(
    await screen.findByPlaceholderText('Please enter the API Key'),
  ).toHaveValue('shared-test-secret');
  expect(screen.getByText('unit-chat')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Confirm batch scope');
  fireEvent.click(screen.getByRole('button', { name: 'Submit batch' }));
  await waitFor(() => expect(BatchService.create).toHaveBeenCalledWith(input));
  expect(await screen.findByText('Task batch-one')).toBeVisible();
  expect(
    screen.queryByDisplayValue('shared-test-secret'),
  ).not.toBeInTheDocument();
});

test('reuses MinerU credential fields and preserves structured values when returning from preview', () => {
  const values = {
    instance_name: 'parser',
    mineru_apiserver: 'http://mineru.invalid:8000',
    mineru_api_token: 'ocr-secret',
    mineru_backend: 'hybrid-http-client',
    mineru_server_url: 'http://vlm.invalid:30000',
    mineru_output_dir: '/tmp/output',
    mineru_delete_output: false,
  };
  const models = [
    { name: 'mineru', model_types: ['ocr'], max_tokens: 0, features: null },
  ];
  const input = modelDistribution(
    'MinerU',
    values,
    models,
    {},
    false,
    new Map(),
  );
  expect(JSON.parse(input.api_key)).toMatchObject({
    mineru_api_token: 'ocr-secret',
    mineru_backend: 'hybrid-http-client',
    mineru_server_url: 'http://vlm.invalid:30000',
  });
  expect(input.base_url).toBe(values.mineru_apiserver);
  expect(providerDraft(input)).toMatchObject(values);
});

test('preserves model capabilities, regional URLs, and numeric-looking API keys', () => {
  const input = modelDistribution(
    'OpenAI-API-Compatible',
    {
      instance_name: 'shared',
      api_key: '12345',
      base_url: 'https://models.invalid/v1',
    },
    [
      {
        name: 'multi',
        model_types: ['chat', 'vision'],
        max_tokens: 32768,
        features: ['is_tools'],
        extra: { custom_setting: true },
      },
    ],
    { chat: 'multi' },
    true,
    new Map([['https://models.invalid/v1', 'cn']]),
  );
  expect(input.models[0]).toMatchObject({
    model_type: ['chat', 'vision'],
    extra: { is_tools: true, custom_setting: true },
  });
  expect(input.region).toBe('cn');
  expect(providerDraft(input)?.api_key).toBe('12345');
});

test.each<[string, Record<string, unknown>]>([
  [
    'Azure-OpenAI',
    {
      api_key: 'azure-test-key',
      api_version: '2024-10-21',
      base_url: 'https://azure.invalid',
    },
  ],
  [
    'Google Cloud',
    {
      google_project_id: 'test-project',
      google_region: 'us-central1',
      google_service_account_key: 'service-test-key',
    },
  ],
  [
    'Tencent Cloud',
    { TencentCloud_sid: 'test-id', TencentCloud_sk: 'test-secret' },
  ],
  ['Fish Audio', { fish_audio_ak: 'test-key', fish_audio_refid: 'test-ref' }],
  [
    'OpenDataLoader',
    {
      opendataloader_apiserver: 'http://parser.invalid',
      opendataloader_api_key: 'parser-test-key',
    },
  ],
  [
    'PaddleOCR',
    {
      paddleocr_api_url: 'http://paddle.invalid',
      paddleocr_access_token: 'paddle-test-token',
      paddleocr_algorithm: 'PaddleOCR-VL',
    },
  ],
  [
    'PaddleOCR.local',
    {
      paddleocr_api_url: 'http://paddle.invalid',
      paddleocr_access_token: 'local-test-token',
    },
  ],
  ['MiniMax', { api_key: 'minimax-test-key', group_id: 'test-group' }],
  [
    'OpenRouter',
    {
      api_key: 'router-test-key',
      provider_order: 'test-order',
      base_url: 'https://router.invalid',
    },
  ],
])(
  'preserves %s credentials when a batch preview is edited',
  (provider, fields) => {
    const values = { instance_name: 'shared', ...fields };
    const input = modelDistribution(
      provider,
      values,
      [
        {
          name: 'test-model',
          model_types: ['chat'],
          max_tokens: 8192,
          features: null,
        },
      ],
      {},
      false,
      new Map(),
    );
    expect(providerDraft(input)).toMatchObject(values);
    expect(
      modelDistribution(
        provider,
        providerDraft(input)!,
        [
          {
            name: 'test-model',
            model_types: ['chat'],
            max_tokens: 8192,
            features: null,
          },
        ],
        {},
        false,
        new Map(),
      ),
    ).toEqual(input);
  },
);

test('copies Bedrock authentication modes without submitting credentials from a different mode', () => {
  const input = modelDistribution(
    'Bedrock',
    {
      instance_name: 'aws',
      auth_mode: 'bedrock_api_key',
      bedrock_api_key: 'aws-test-key',
      bedrock_region: 'us-east-1',
      bedrock_ak: 'unused-id',
      bedrock_sk: 'unused-secret',
    },
    [
      {
        name: 'test-model',
        model_types: ['chat'],
        max_tokens: 8192,
        features: null,
      },
    ],
    {},
    false,
    new Map(),
  );
  expect(JSON.parse(input.api_key)).toEqual({
    auth_mode: 'bedrock_api_key',
    bedrock_api_key: 'aws-test-key',
    bedrock_region: 'us-east-1',
  });
  expect(providerDraft(input)).toMatchObject({
    auth_mode: 'bedrock_api_key',
    bedrock_api_key: 'aws-test-key',
    bedrock_region: 'us-east-1',
  });
});

test('searches the shared provider list and switches to provider-specific OCR fields', async () => {
  jest.mocked(BatchService.models).mockImplementation(async (provider) =>
    provider === 'MinerU'
      ? [
          {
            name: 'MinerU-model',
            model_types: ['ocr'],
            max_tokens: 0,
            features: [],
          },
        ]
      : [],
  );
  jest.mocked(BatchService.providers).mockResolvedValue([
    { name: 'OpenAI-API-Compatible', model_types: ['chat'], url: {} },
    { name: 'MinerU', model_types: ['ocr'], url: {} },
  ]);
  mount('models', [{ user_id: 'alice' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Distribute models' }));
  await screen.findByTestId('sidebar-provider-MinerU');
  fireEvent.change(screen.getByTestId('sidebar-provider-search'), {
    target: { value: 'mine' },
  });
  expect(
    screen.queryByTestId('sidebar-provider-OpenAI-API-Compatible'),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId('sidebar-provider-MinerU'));
  expect(screen.getByTestId('provider-header-MinerU')).toBeVisible();
  expect(
    document.querySelector('input[name="mineru_apiserver"]'),
  ).toBeInTheDocument();
  expect(
    document.querySelector('input[name="mineru_api_token"]'),
  ).toBeInTheDocument();
  await screen.findByText('MinerU-model');
  fireEvent.change(document.querySelector('input[name="mineru_apiserver"]')!, {
    target: { value: 'http://mineru.invalid:9987' },
  });
  fireEvent.change(document.querySelector('input[name="mineru_api_token"]')!, {
    target: { value: 'mineru-test-token' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Select MinerU-model' }));
  fireEvent.click(screen.getByRole('button', { name: 'Test selected models' }));
  await waitFor(() => expect(BatchService.verify).toHaveBeenCalled());
  const [provider, connection, model] = jest.mocked(BatchService.verify).mock
    .calls[0];
  expect(provider).toBe('MinerU');
  expect(connection.base_url).toBe('http://mineru.invalid:9987');
  expect(JSON.parse(connection.api_key!)).toMatchObject({
    mineru_apiserver: 'http://mineru.invalid:9987',
    mineru_api_token: 'mineru-test-token',
    mineru_backend: 'pipeline',
  });
  expect(model.model_types).toEqual(['ocr']);
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Test selected models' }),
    ).toBeEnabled(),
  );
  expect(BatchService.create).not.toHaveBeenCalled();
});

test('retains SoMark feature switches when editing a selected model', async () => {
  jest
    .mocked(BatchService.providers)
    .mockResolvedValue([{ name: 'SoMark', model_types: ['ocr'], url: {} }]);
  mount('models', [{ user_id: 'alice' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Distribute models' }));
  fireEvent.click(await screen.findByTestId('sidebar-provider-SoMark'));
  fireEvent.click(
    screen.getByRole('button', { name: 'Add model', exact: true }),
  );
  fireEvent.change(screen.getByPlaceholderText('Model name'), {
    target: { value: 'somark-test' },
  });
  fireEvent.click(document.querySelector('button[name="model_types"]')!);
  fireEvent.click(screen.getByRole('option', { name: 'OCR', exact: true }));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(
    screen.getByRole('switch', { name: 'Enable Table Image' }),
  ).toBeChecked();
  fireEvent.click(
    screen.getByRole('switch', { name: 'Enable Image Understanding' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Use model' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Edit model' }));
  expect(
    screen.getByRole('switch', { name: 'Enable Table Image' }),
  ).toBeChecked();
  expect(
    screen.getByRole('switch', { name: 'Enable Image Understanding' }),
  ).not.toBeChecked();
});

test('loads configured dataset models lazily, searches cascading choices and preserves the reference in preview', async () => {
  const targets = [{ dataset_id: 'dataset-1' }, { dataset_id: 'dataset-2' }];
  jest
    .mocked(BatchService.datasetModels)
    .mockImplementation(async (_targets, type) => ({
      total_datasets: 2,
      models:
        type === 'ocr'
          ? [
              {
                provider: 'MinerU',
                instance: 'platform',
                name: 'MinerU-model',
                dataset_count: 2,
              },
              {
                provider: 'MinerU',
                instance: 'second',
                name: 'other-model',
                dataset_count: 1,
              },
              {
                provider: 'MiniCPM-OCR',
                instance: 'platform',
                name: 'mini-model',
                dataset_count: 1,
              },
            ]
          : [
              {
                provider: 'OpenAI',
                instance: 'embed',
                name: 'embed-model',
                dataset_count: 2,
              },
            ],
    }));
  mount('datasets', targets);
  fireEvent.click(
    screen.getByRole('button', { name: 'Configure / reparse datasets' }),
  );
  expect(BatchService.datasetModels).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('combobox', { name: 'PDF parser' }));
  fireEvent.click(
    screen.getByRole('option', { name: 'Configured OCR model (MinerU, etc.)' }),
  );
  await waitFor(() => expect(screen.getByTestId('ocr-provider')).toBeEnabled());
  expect(BatchService.datasetModels).toHaveBeenCalledWith(
    targets,
    'ocr',
    expect.any(AbortSignal),
  );
  expect(screen.getByTestId('ocr-instance')).toBeDisabled();
  fireEvent.click(screen.getByTestId('ocr-provider'));
  fireEvent.change(screen.getByPlaceholderText('Search...'), {
    target: { value: 'Miner' },
  });
  expect(
    screen.queryByRole('option', { name: 'MiniCPM-OCR' }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('option', { name: 'MinerU' }));
  fireEvent.click(screen.getByTestId('ocr-instance'));
  fireEvent.click(screen.getByRole('option', { name: 'second' }));
  fireEvent.click(screen.getByTestId('ocr-model'));
  fireEvent.click(screen.getByRole('option', { name: /other-model/ }));
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Targets without this model will fail preview',
  );
  fireEvent.click(screen.getByTestId('ocr-instance'));
  fireEvent.click(screen.getByRole('option', { name: 'platform' }));
  expect(screen.getByTestId('ocr-model')).not.toHaveTextContent('other-model');
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  expect(BatchService.preview).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTestId('ocr-model'));
  fireEvent.click(screen.getByRole('option', { name: /MinerU-model/ }));
  fireEvent.click(
    screen.getByRole('checkbox', { name: 'Change embedding model' }),
  );
  await waitFor(() =>
    expect(screen.getByTestId('embedding-provider')).toBeEnabled(),
  );
  expect(BatchService.datasetModels).toHaveBeenCalledWith(
    targets,
    'embedding',
    expect.any(AbortSignal),
  );
  fireEvent.click(screen.getByTestId('embedding-provider'));
  expect(
    screen.queryByRole('option', { name: 'MinerU' }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('option', { name: 'OpenAI' }));
  fireEvent.click(screen.getByTestId('embedding-instance'));
  fireEvent.click(screen.getByRole('option', { name: 'embed' }));
  fireEvent.click(screen.getByTestId('embedding-model'));
  fireEvent.click(screen.getByRole('option', { name: /embed-model/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Confirm batch scope');
  expect(jest.mocked(BatchService.preview).mock.calls[0][0]).toMatchObject({
    targets,
    dataset: {
      ocr: { provider: 'MinerU', instance: 'platform', name: 'MinerU-model' },
      embedding: { provider: 'OpenAI', instance: 'embed', name: 'embed-model' },
    },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Back to edit' }));
  await waitFor(() => expect(screen.getByTestId('ocr-provider')).toBeEnabled());
  expect(screen.getByTestId('ocr-model')).toHaveTextContent('MinerU-model');
  fireEvent.click(screen.getByTestId('ocr-provider'));
  fireEvent.click(screen.getByRole('option', { name: 'MiniCPM-OCR' }));
  expect(screen.getByTestId('ocr-instance')).not.toHaveTextContent('platform');
  expect(screen.getByTestId('ocr-model')).toBeDisabled();
  expect(BatchService.create).not.toHaveBeenCalled();
  expect(BatchService.providers).not.toHaveBeenCalled();
});

test('configured model loading errors can be retried and empty results explain distribution', async () => {
  jest
    .mocked(BatchService.datasetModels)
    .mockRejectedValueOnce(new Error('unavailable'));
  mount('datasets', [{ dataset_id: 'dataset-1' }]);
  fireEvent.click(
    screen.getByRole('button', { name: 'Configure / reparse datasets' }),
  );
  fireEvent.click(
    screen.getByRole('checkbox', { name: 'Change embedding model' }),
  );
  await screen.findByText(
    'Failed to load configured models. Refresh to retry.',
  );
  expect(screen.getByTestId('embedding-provider')).toBeDisabled();
  fireEvent.click(
    screen.getByRole('button', { name: 'Refresh configured models' }),
  );
  await screen.findByText(/No configured models of this type/);
  expect(BatchService.datasetModels).toHaveBeenCalledTimes(2);
});

test('dataset reparse is optional and confirmation describes replacement of existing results', async () => {
  jest.mocked(BatchService.preview).mockResolvedValue({
    items: [{ ...Item, kind: 'datasets', target_id: 'dataset-1' }],
    documents: 45,
  });
  mount('datasets', [{ dataset_id: 'dataset-1' }]);
  fireEvent.click(
    screen.getByRole('button', { name: 'Configure / reparse datasets' }),
  );
  expect(
    screen.getByRole('checkbox', { name: 'Reparse all existing documents' }),
  ).not.toBeChecked();
  fireEvent.click(
    screen.getByRole('checkbox', { name: 'Reparse all existing documents' }),
  );
  fireEvent.change(screen.getByLabelText('Chunk token size (optional)'), {
    target: { value: '1024' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Confirm batch scope');
  expect(BatchService.preview).toHaveBeenCalledWith(
    expect.objectContaining({
      dataset: { sync_documents: true, reparse: true, chunk_size: 1024 },
    }),
  );
  expect(screen.getByText(/45 existing documents/)).toBeVisible();
  expect(screen.getByText(/Reparsing replaces old chunks/)).toBeVisible();
  expect(BatchService.create).not.toHaveBeenCalled();
});

test('failed preview cannot be submitted', async () => {
  jest.mocked(BatchService.preview).mockResolvedValue({
    items: [{ ...Item, status: 'failed', error: 'Workspace unavailable' }],
    documents: 0,
  });
  mount('datasets', [{ dataset_id: 'dataset-1' }]);
  fireEvent.click(
    screen.getByRole('button', { name: 'Configure / reparse datasets' }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Preview changes' }));
  await screen.findByText('Workspace unavailable');
  expect(screen.getByRole('button', { name: 'Submit batch' })).toBeDisabled();
});

test('reopens durable task history and retries failed items only after the task ends', async () => {
  jest.mocked(BatchService.list).mockResolvedValue({
    jobs: [
      {
        id: 'batch-one',
        kind: 'models',
        status: 'completed_with_errors',
        created_at: '2026-12-04T01:00:00Z',
      },
    ],
  });
  jest.mocked(BatchService.detail).mockResolvedValue({
    job: {
      id: 'batch-one',
      kind: 'models',
      status: 'completed_with_errors',
      created_at: '2026-12-04T01:00:00Z',
    },
    items: [{ ...Item, status: 'failed', error: 'Missing model' }],
    counts: [{ status: 'failed', count: 1 }],
  });
  jest.mocked(BatchService.retry).mockResolvedValue(undefined);
  mount('models', []);
  fireEvent.click(screen.getByRole('button', { name: 'Batch tasks' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Details' }));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Retry failed items' }),
  );
  await waitFor(() =>
    expect(BatchService.retry).toHaveBeenCalledWith('batch-one'),
  );
});
