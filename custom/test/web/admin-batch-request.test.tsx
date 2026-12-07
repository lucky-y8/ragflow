import { adminRequest } from '@/services/admin-service';
import { AxiosError } from 'axios';
import { BatchService } from '@custom/admin-batch/service';

jest.mock('@/components/ui/message', () => ({
  __esModule: true,
  default: { error: jest.fn() },
}));
jest.mock('@/utils/simple-history-util', () => ({
  history: { push: jest.fn() },
}));
jest.mock('@/utils/api', () => ({ __esModule: true, default: {} }));
jest.mock('@/locales/config', () => ({
  __esModule: true,
  default: { t: (key: string) => key },
}));
jest.mock('@/utils/request', () => ({ ResultCode: {}, RetcodeMessage: {} }));
jest.mock('@/utils/authorization-util', () => ({
  adminStorage: {
    getAuthorization: () => 'Bearer local-test-session',
    removeAll: jest.fn(),
  },
}));

const OriginalAdapter = adminRequest.defaults.adapter;
test('dataset model choices use the admin session and selected dataset scope', async () => {
  const targets = [{ dataset_id: 'dataset-1' }];
  const signal = new AbortController().signal;
  adminRequest.defaults.adapter = async (config) => {
    expect(config.url).toBe('/api/v1/admin/platform/batches/dataset-models');
    expect(config.headers.get('Authorization')).toBe(
      'Bearer local-test-session',
    );
    expect(JSON.parse(config.data)).toEqual({ targets, model_type: 'ocr' });
    expect(config.signal).toBe(signal);
    return {
      data: { code: 0, data: { models: [], total_datasets: 1 } },
      status: 200,
      statusText: 'OK',
      config,
      headers: {},
    };
  };
  await expect(
    BatchService.datasetModels(targets, 'ocr', signal),
  ).resolves.toEqual({ models: [], total_datasets: 1 });
});
afterEach(() => {
  adminRequest.defaults.adapter = OriginalAdapter;
  jest.clearAllMocks();
});

test('model discovery retains the server message for HTTP failures', async () => {
  adminRequest.defaults.adapter = async (config) => {
    throw new AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      config,
      undefined,
      {
        data: { code: 400, message: 'Not a MinerU service' },
        status: 400,
        statusText: 'Bad Request',
        config,
        headers: {},
      },
    );
  };
  await expect(BatchService.models('MinerU', {})).rejects.toThrow(
    'Not a MinerU service',
  );
});

test('batch provider catalog uses the admin route and session', async () => {
  const providers = [{ name: 'OpenAI', model_types: ['chat'], url: {} }];
  adminRequest.defaults.adapter = async (config) => {
    expect(config.url).toBe('/api/v1/admin/platform/batches/providers');
    expect(config.headers.get('Authorization')).toBe(
      'Bearer local-test-session',
    );
    return {
      data: { code: 0, data: providers },
      status: 200,
      statusText: 'OK',
      config,
      headers: {},
    };
  };
  await expect(BatchService.providers()).resolves.toEqual(providers);
});

test('catalog business errors remain visible to the batch form', async () => {
  adminRequest.defaults.adapter = async (config) => ({
    data: { code: 403, data: null, message: 'Catalog access denied' },
    status: 200,
    statusText: 'OK',
    config,
    headers: {},
  });
  await expect(BatchService.providers()).rejects.toThrow(
    'Catalog access denied',
  );
});

test('model discovery and verification use POST admin routes and draft credentials', async () => {
  const connection = {
    api_key: 'draft-secret',
    base_url: 'https://model.invalid/v1',
    region: 'default',
  };
  const signal = new AbortController().signal;
  let calls = 0;
  adminRequest.defaults.adapter = async (config) => {
    expect(config.method).toBe('post');
    expect(config.params).toBeUndefined();
    expect(config.signal).toBe(signal);
    expect(config.headers.get('Authorization')).toBe(
      'Bearer local-test-session',
    );
    expect(config.url).toBe(
      `/api/v1/admin/platform/batches/providers/OpenAI-API-Compatible/${calls === 0 ? 'models' : 'connection/verify'}`,
    );
    const body = JSON.parse(config.data);
    expect(body).toMatchObject(connection);
    expect(body.instance_id).toBeUndefined();
    expect(body.use_saved_credentials).toBeUndefined();
    if (calls > 0)
      expect(body.model_info).toEqual([
        {
          model_name: 'unit-chat',
          model_type: ['chat'],
          max_tokens: 8192,
          extra: { is_tools: true },
        },
      ]);
    calls++;
    return {
      data: {
        code: 0,
        data: [
          { name: 'unit-chat', model_types: ['chat'], context_length: 8192 },
        ],
      },
      status: 200,
      statusText: 'OK',
      config,
      headers: {},
    };
  };
  const models = await BatchService.models(
    'OpenAI-API-Compatible',
    connection,
    signal,
  );
  expect(models[0]).toMatchObject({
    name: 'unit-chat',
    max_tokens: 8192,
    features: [],
  });
  await BatchService.verify(
    'OpenAI-API-Compatible',
    connection,
    { ...models[0], extra: { is_tools: true } },
    signal,
  );
  expect(calls).toBe(2);
});
