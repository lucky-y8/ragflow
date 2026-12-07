// Describe durable admin batches with the same wire types used by the Go handlers.
// 按 Go 处理函数的请求类型描述持久化超管批量任务。
export function addBatchAPI(add) {
  const str = { type: 'string' };
  const bool = { type: 'boolean', default: false };
  const array = (items) => ({ type: 'array', items });
  const object = (properties, required = []) => ({
    type: 'object',
    properties,
    required,
  });
  const reference = object({ provider: str, instance: str, name: str }, [
    'provider',
    'instance',
    'name',
  ]);
  const input = object(
    {
      request_id: {
        ...str,
        pattern: '^[a-zA-Z0-9-]{16,64}$',
        description:
          'Client UUID. Retrying identical payload with the same ID returns the existing job.',
      },
      kind: { ...str, enum: ['models', 'datasets'] },
      targets: {
        ...array(object({ user_id: str, tenant_id: str, dataset_id: str })),
        minItems: 1,
        maxItems: 1000,
        description:
          'models: user_id required, tenant_id defaults to user_id; datasets: dataset_id required, owner and workspace resolved server-side.',
      },
      models: object(
        {
          provider: str,
          instance: str,
          api_key: { ...str, writeOnly: true },
          base_url: str,
          region: str,
          overwrite: bool,
          models: {
            ...array(
              object(
                {
                  model_name: str,
                  model_type: array(str),
                  max_tokens: { type: 'integer', minimum: 0 },
                  extra: { type: 'object' },
                },
                ['model_name', 'model_type'],
              ),
            ),
            minItems: 1,
            maxItems: 100,
          },
          defaults: {
            type: 'object',
            additionalProperties: str,
            description:
              'model type -> supplied model name; only specified defaults change.',
          },
        },
        ['provider', 'instance', 'models'],
      ),
      dataset: object({
        embedding: reference,
        ocr: reference,
        pdf_method: {
          ...str,
          enum: ['DeepDOC', 'Plain Text'],
          description: 'Mutually exclusive with ocr.',
        },
        parser_id: str,
        parser_config: { type: 'object', additionalProperties: true },
        chunk_size: { type: 'integer', minimum: 1, maximum: 8192 },
        overlap: { type: 'integer', minimum: 0, maximum: 90 },
        sync_documents: bool,
        reparse: bool,
      }),
    },
    ['request_id', 'kind', 'targets'],
  );
  const job = object({
    id: str,
    kind: str,
    status: str,
    created_at: { ...str, format: 'date-time' },
    updated_at: { ...str, format: 'date-time' },
  });
  const item = object({
    id: { type: 'integer' },
    kind: str,
    target_id: str,
    user_id: str,
    tenant_id: str,
    dataset_id: str,
    name: str,
    status: str,
    error: str,
    task_id: str,
    run_id: str,
    progress: { type: 'number' },
  });
  const policy = {
    security: [{ PlatformKey: [] }, { AdminSession: [] }],
    description:
      '由 Go Admin 执行。超管会话或已授权的平台 Key 可调用。平台 Key 仅能读取/重试自己创建的任务；超管可查看全部。模型分发默认补齐，overwrite=true 才覆盖同名实例凭据及指定模型。解析设置分别按各空间解析模型 ID。已有向量必须通过兼容检查，不提供绕过检查的嵌入模型切换。reparse=true 复用原解析队列，清理旧解析结果后重新入队；sync_documents=true 才把知识库设置同步到已有文档。原始文件保留。仅处理普通用户拥有的空间。重启后未完成任务可继续，关闭网页不会中止。API Key 仅保存在加密请求中，不在响应返回。',
  };
  const base = '/api/v1/admin/platform/batches';
  add(
    'post',
    base + '/dataset-models',
    '查询所选知识库已配置的模型',
    object(
      {
        targets: {
          ...array(
            object({ dataset_id: { ...str, minLength: 1, maxLength: 32 } }, [
              'dataset_id',
            ]),
          ),
          minItems: 1,
          maxItems: 1000,
        },
        model_type: { ...str, enum: ['embedding', 'ocr'] },
      },
      ['targets', 'model_type'],
    ),
    object({
      models: array(
        object({ ...reference.properties, dataset_count: { type: 'integer' } }),
      ),
      total_datasets: { type: 'integer' },
    }),
    {
      security: policy.security,
      description:
        '仅查询知识库所有者在对应工作空间中启用的已配置模型。按供应商、实例、模型名称去重，dataset_count 表示覆盖的所选知识库数。无模型时返回空数组；目标不存在、停用或归属无效时返回错误。只读数据库，不返回凭据、不调用模型、不修改配置。预览仍逐个校验模型可用性。',
    },
  );
  const connection = object({
    api_key: {
      oneOf: [str, { type: 'object', additionalProperties: true }],
      writeOnly: true,
    },
    base_url: str,
    region: str,
  });
  const model = object(
    {
      model_name: str,
      model_type: array(str),
      max_tokens: { type: 'integer', minimum: 0 },
      extra: { type: 'object' },
    },
    ['model_name', 'model_type'],
  );
  const modelPolicy = {
    security: policy.security,
    parameters: [
      { name: 'provider_name', in: 'path', required: true, schema: str },
    ],
    description:
      '使用本次表单凭据，禁止读取已保存实例；不写入用户配置。凭据通过 JSON 请求体传递。空连接参数返回内置模型目录；填入地址及凭据时复用个人模型设置的远端发现逻辑。连接测试实际调用模型驱动，可能产生供应商费用。每次测试仅允许一个模型。',
  };
  add(
    'post',
    base + '/providers/{provider_name}/models',
    '加载批量配置的可用模型',
    connection,
    array(
      object({
        name: str,
        model_types: array(str),
        max_tokens: { type: 'integer' },
        features: array(str),
      }),
    ),
    modelPolicy,
  );
  add(
    'post',
    base + '/providers/{provider_name}/connection/verify',
    '测试批量模型配置的连接',
    object(
      {
        ...connection.properties,
        model_info: { ...array(model), minItems: 1, maxItems: 1 },
      },
      ['model_info'],
    ),
    { nullable: true },
    modelPolicy,
  );
  add(
    'get',
    base + '/providers',
    '获取批量模型配置可用的供应商目录',
    undefined,
    array(
      object({
        name: str,
        model_types: array(str),
        url: { type: 'object', nullable: true, additionalProperties: str },
        url_hint: str,
        rank: { type: 'integer' },
      }),
    ),
    {
      security: policy.security,
      description:
        '超管会话或具备此接口权限的平台 Key 可调用。返回公共供应商目录，不读取用户已配置的实例或密钥；不需要目标用户或工作空间。',
    },
  );
  add(
    'post',
    base + '/preview',
    '预览模型分发或知识库批量配置',
    { ...input, required: ['kind', 'targets'] },
    object({ items: array(item), documents: { type: 'integer' } }),
    policy,
  );
  add('post', base, '提交持久化批量任务（幂等）', input, job, policy);
  add(
    'get',
    base,
    '列出最近 30 个批量任务',
    undefined,
    object({ jobs: array(job) }),
    policy,
  );
  add(
    'get',
    base + '/{job_id}',
    '读取批量任务进度和逐项结果',
    undefined,
    object({
      job,
      items: array(item),
      counts: array(object({ status: str, count: { type: 'integer' } })),
      page: { type: 'integer' },
      page_size: { type: 'integer' },
    }),
    {
      ...policy,
      parameters: [
        { name: 'job_id', in: 'path', required: true, schema: str },
        {
          name: 'page',
          in: 'query',
          schema: { type: 'integer', minimum: 1, default: 1 },
        },
        {
          name: 'page_size',
          in: 'query',
          schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        },
      ],
    },
  );
  add(
    'post',
    base + '/{job_id}/retry',
    '重试已结束批量任务的失败项',
    undefined,
    object({ id: str }),
    policy,
  );
}
