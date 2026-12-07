// Keep reviewed input documentation separate from response schemas and route inventory.
// 将已核对的入参说明与响应结构、只读路由目录分开维护。

/** @typedef {Record<string, any>} Schema */
/** @typedef {[description: string, example: any]} FieldDoc */
const datasetID = '11111111111111111111111111111111';
const documentID = '22222222222222222222222222222222';
const userID = '33333333333333333333333333333333';
const tenantID = '44444444444444444444444444444444';
const modelID = '55555555555555555555555555555555';
const modelName = 'text-embedding-v4';
const reference = {
  provider: 'Tongyi-Qianwen',
  instance: 'platform',
  name: modelName,
};
const modelInfo = {
  model_name: modelName,
  model_type: ['embedding'],
  max_tokens: 8192,
};
const metadata = {
  logic: 'and',
  conditions: [{ name: '部门', comparison_operator: 'is', value: '采购部' }],
};

/** @type {Record<string, FieldDoc>} */
const fields = {
  dataset_id: [
    '知识库 ID，从知识库列表取得；必须替换为有权访问的真实 ID。',
    datasetID,
  ],
  dataset_ids: [
    '查询范围内的知识库 ID 列表；只能填写当前身份有权访问的知识库。',
    [datasetID],
  ],
  document_id: ['文档 ID，从目标知识库的文档列表取得。', documentID],
  document_ids: [
    '目标文档 ID 列表。查询时省略或传空数组表示不按文档缩小范围；解析和停止接口必须明确指定文档。',
    [documentID],
  ],
  doc_ids: [
    '要启用或停用的文档 ID 列表，文档必须属于路径指定的知识库。',
    [documentID],
  ],
  user_id: [
    '目标普通用户 ID，从平台用户列表取得。批量模型分发必须指定，知识库批量配置由服务端解析所有者。',
    userID,
  ],
  tenant_id: [
    '工作空间 ID。平台用户管理要求目标用户拥有此空间；批量模型分发省略时使用 user_id 对应的默认空间。',
    tenantID,
  ],
  page: ['页码，从 1 开始。只影响本次返回的分页，不表示仅扫描这一页。', 1],
  page_size: ['每页返回条数，具体上限和默认值见字段约束。', 10],
  size: [
    '每页条数；同时提供 page_size 时以 page_size 为准，建议使用 page_size。',
    10,
  ],
  description: [
    '知识库用途说明，供知识库列表及详情展示。',
    '采购合同与供应商资料',
  ],
  avatar: ['知识库头像内容或地址，沿用知识库配置页面的头像字段格式。', ''],
  embedding_model: [
    '嵌入模型的完整引用：模型名称@实例名称@供应商；必须是当前空间已配置的模型。已有向量时修改需满足兼容检查。',
    `${modelName}@platform@Tongyi-Qianwen`,
  ],
  language: ['知识库主要语言。', 'Chinese'],
  permission: [
    '知识库可见范围：me 为个人，team 为工作空间成员；仍需通过业务权限检查。',
    'me',
  ],
  parser_id: [
    '内置解析模板标识，如 general；不是 MinerU 等模型供应商名称。切换模板时先应用模板默认参数。',
    'general',
  ],
  parser_config: [
    '按组件节点 ID 分组的解析配置；从知识库或文档详情取得实际节点 ID 后修改，例如 GeneralChunker:SixApplesFall 下的 chunk_token_size。扁平的 chunk_token_num 等字段会被丢弃。批量配置只合并指定参数；未指定项保留。',
    { 'GeneralChunker:SixApplesFall': { chunk_token_size: 512 } },
  ],
  pipeline_id: [
    '已创建的解析流水线 ID，parse_type=2 时使用。',
    '66666666666666666666666666666666',
  ],
  pipeline_version_id: [
    '解析流水线的版本 ID，须属于 pipeline_id 指定的流水线。',
    '77777777777777777777777777777777',
  ],
  parse_type: [
    '解析方式：1 使用内置模板 parser_id；2 使用解析流水线 pipeline_id。',
    1,
  ],
  pagerank: ['知识库排序权重，影响检索排序。', 0],
  connectors: [
    '知识库关联的数据连接器列表。',
    [{ id: '88888888888888888888888888888888', auto_parse: '1' }],
  ],
  auto_parse: ['连接器同步文件后的自动解析开关：字符串 1 开启，0 关闭。', '1'],
  meta_fields: [
    '文档元数据键值对象，可用于检索前的元数据筛选。',
    { 部门: '采购部', 年份: '2026' },
  ],
  case_sensitive: [
    '是否区分英文字母大小写；默认 true。中文不受大小写开关影响。',
    true,
  ],
  match_mode: [
    '多关键词匹配方式：any 命中任一词；all 要求同一文件包含全部词。',
    'any',
  ],
  field_keyword: [
    '要提取值的单个字段关键词，与 field_keywords、filters 三选一。',
    '供应商名称',
  ],
  field_keywords: [
    '要提取值的多个字段关键词，与 field_keyword、filters 三选一。命中任一字段即可返回，不跨记录拼接。',
    ['供应商名称', '财产描述'],
  ],
  filters: [
    '同一记录内必须同时满足的条件（AND）。金额或日期范围用同一字段的 gte 和 lte 两条条件表示。与字段关键词模式互斥。',
    [
      {
        field: '合同金额',
        operator: 'gte',
        value: '10000',
        value_type: 'number',
      },
    ],
  ],
  field: ['待匹配的结构化字段名称，应与文件解析出的字段名一致。', '合同金额'],
  operator: [
    '比较方式：eq 等于、contains 包含；数字和日期还支持 gt 大于、gte 大于等于、lt 小于、lte 小于等于。字符串仅支持 eq/contains。',
    'gte',
  ],
  value: [
    '比较值，始终使用 JSON 字符串。金额如 10000.50，日期建议 YYYY-MM-DD；具体解释由 value_type 决定。',
    '10000.50',
  ],
  value_type: [
    '值的解析类型：string 文本、number 数值或金额、date 日期。决定可用比较运算。',
    'number',
  ],
  rerank_candidates_count: [
    '参与最终排序的候选切片数，默认 64；分页需要 page × page_size 不超过候选范围。此接口不是全量字面匹配。',
    64,
  ],
  use_kg: [
    '是否同时使用知识图谱检索，需要知识库已有可用图谱数据。默认 false。',
    false,
  ],
  knn_top_k: ['向量近邻召回数量，1–2048，默认 1024。不是最终返回条数。', 1024],
  knn_num_candidates: [
    '向量检索候选数量，1–10000，默认 2048，必须大于或等于 knn_top_k。',
    2048,
  ],
  cross_languages: [
    '将问题扩展到指定语言后检索，可能调用聊天模型；空数组表示不做跨语言扩展。',
    ['English'],
  ],
  search_id: [
    '已保存的搜索配置 ID。提供后会读取该配置并覆盖部分请求检索参数；不使用保存配置时省略。',
    '99999999999999999999999999999999',
  ],
  metadata_condition: [
    '元数据条件对象：logic 为 and/or，conditions 每项含 name、comparison_operator、value。提供时优先于 meta_data_filter。',
    metadata,
  ],
  meta_data_filter: [
    '元数据过滤对象。手动模式使用 method=manual、logic=and/or、manual 数组，每项含 key、op、value；未筛选时传空对象。',
    {
      method: 'manual',
      logic: 'and',
      manual: [{ key: '部门', op: 'is', value: '采购部' }],
    },
  ],
  rerank_id: [
    '已配置的重排模型引用；不启用重排模型时省略。可使用完整 模型@实例@供应商 名称。',
    'gte-rerank-v2@platform@Tongyi-Qianwen',
  ],
  keyword: [
    '是否借助聊天模型提取关键词扩展问题；不是精确字面匹配开关，默认 false。',
    false,
  ],
  highlight: [
    '是否返回检索结果中的高亮文本。高亮基于检索词，不等同于完整关键词精确匹配。',
    true,
  ],
  similarity_threshold: [
    '最低相似度阈值，范围 0–1，默认 0.2；低于阈值的切片被过滤。',
    0.2,
  ],
  keywords_similarity_weight: [
    '关键词相似度权重，范围 0–1。转换后的向量权重为 1 减此值；同时指定向量权重时须一致。',
    0.7,
  ],
  vector_similarity_weight: [
    '向量相似度权重，范围 0–1，默认 0.3；剩余部分为关键词权重。设为 0 也不代表完整短语精确匹配。',
    0.3,
  ],
  include_knowledge_compilation: [
    '是否包含知识编译生成的内容；传 false 仅检索原始文档切片。',
    false,
  ],
  knowledge_compilation_scope: [
    '知识编译内容范围：dataset 知识库级、document 文档级、all 两者；与 include_knowledge_compilation 配合。',
    'all',
  ],
  version: [
    '平台 Key 配置版本，用于并发修改检查。新增用 0；修改、重置或删除填写列表返回的最新 version，过期版本返回 409。',
    1,
  ],
  all_scopes: [
    '是否允许权限目录中的全部接口，默认 true；false 时仅允许 scopes 中列出的接口。',
    true,
  ],
  scopes: [
    '授权接口 ID 列表，从平台 Key 列表的 catalog 取得。必须完整匹配 METHOD + 路由模板，冒号参数保持原样。all_scopes=true 时无需逐项选择。',
    ['GET /api/v1/admin/platform/datasets'],
  ],
  expires_at: [
    '平台 Key 到期时间，RFC 3339 / ISO 8601 格式并带时区。null 表示永久；新增或修改截止时间必须在未来。',
    null,
  ],
  username: ['用于登录的用户邮箱，创建普通账号时使用。', 'user@example.com'],
  password: [
    '使用当前部署 conf/public.pem 的 RSA PKCS#1 v1.5 加密密码，再进行 Base64 编码。不能提交明文密码；示例为占位文本。',
    'REPLACE_WITH_BASE64_RSA_ENCRYPTED_PASSWORD',
  ],
  nickname: ['用户显示名称，不改变登录邮箱。', '采购部用户'],
  active: ['是否允许账号使用服务：true 启用，false 停用。', true],
  provider: ['模型供应商的准确名称，从供应商目录选择。', 'Tongyi-Qianwen'],
  provider_name: ['模型供应商的准确名称，从供应商目录选择。', 'Tongyi-Qianwen'],
  instance: [
    '模型实例名称。批量配置在各目标空间按此名称解析实例，不使用管理员自己的实例 ID。',
    'platform',
  ],
  instance_name: ['供应商下的实例名称，用于区分不同地址或凭据。', 'platform'],
  instances: ['待删除的实例名称列表，均须属于路径指定的供应商。', ['platform']],
  model_provider: [
    '默认模型所在的供应商名称，与 model_instance、model_name 配合；优先推荐使用 model_id。',
    'Tongyi-Qianwen',
  ],
  model_instance: [
    '默认模型所在的实例名称，须在目标空间真实存在。',
    'platform',
  ],
  model_id: [
    '已配置模型的内部 ID，从目标工作空间的模型列表取得，不是模型名称。',
    modelID,
  ],
  max_tokens: ['模型支持的 Token 上限，按供应商模型规格填写。', 8192],
  extra: [
    '供应商模型的附加配置，结构由具体模型驱动决定；无需额外参数时使用空对象。',
    {},
  ],
  api_key: [
    '模型供应商凭据，必须替换为实际 Key；无需鉴权的服务可留空。支持对象的接口按供应商约定传结构化凭据，不是 RAGFlow 平台 Key。',
    'REPLACE_WITH_PROVIDER_API_KEY',
  ],
  base_url: [
    'RAGFlow 服务端可访问的模型服务地址，路径按供应商协议填写；示例地址需要替换。',
    'http://model-server:8000/v1',
  ],
  region: [
    '供应商要求的服务区域，如 Bedrock 的区域；不需要区域的供应商可省略。',
    'us-east-1',
  ],
  clear_api_key: [
    '显式清空已保存凭据。仅在确定无需凭据时设为 true，保留凭据时省略或传 false。',
    false,
  ],
  model_info: [
    '实例的模型定义列表。更新实例时这是完整保留列表，传空数组会清空该实例模型；连接测试仅允许一个模型。',
    [modelInfo],
  ],
  request_id: [
    '客户端生成的 16–64 位字母、数字或连字符标识（如 UUID）。同一请求原样重试使用相同 ID，返回原任务；新操作使用新 ID。预览可省略，提交必填。',
    'a5b6c7d8-1234-4567-8901-123456789abc',
  ],
  targets: [
    '批量目标，最多 1000 项。models 任务指定 user_id，可选 tenant_id；datasets 任务指定 dataset_id，由服务端解析所有者和空间。',
    [{ user_id: userID }],
  ],
  overwrite: [
    '默认 false，仅补齐缺失模型并保留已有凭据；true 覆盖同名实例凭据及本次指定模型，不删除未选模型。',
    false,
  ],
  defaults: [
    '随本次模型分发设置的默认模型映射，键为模型类型，值为本次 models 列表中的模型名称；省略的类型保持原默认值。',
    { embedding: modelName },
  ],
  dataset: [
    'kind=datasets 时使用的批量知识库设置。只修改提供的选项。',
    { embedding: reference, sync_documents: true, reparse: false },
  ],
  embedding: [
    '要设置的嵌入模型引用。每个目标空间必须存在同名供应商、实例和模型；已有向量需通过兼容检查。',
    reference,
  ],
  ocr: [
    'PDF 解析使用的已配置 OCR 模型引用，如 MinerU。与 pdf_method 互斥，各目标空间必须已配置对应模型。',
    { provider: 'MinerU', instance: 'platform', name: 'MinerU-model' },
  ],
  pdf_method: [
    '内置 PDF 解析方式：DeepDOC 或 Plain Text。与 ocr 二选一；都省略时保留当前 PDF 解析器。',
    'DeepDOC',
  ],
  chunk_size: ['切片目标 Token 数，范围 1–8192；不表示按字符数切分。', 512],
  overlap: ['相邻切片重叠比例，单位百分比，范围 0–90；10 表示 10%。', 10],
  sync_documents: [
    '是否把本次知识库解析设置同步到已有文档，默认 false。只同步配置不会自动重新解析。',
    false,
  ],
  reparse: [
    '是否重新解析全部已有文档，默认 false。开启后清理旧解析结果并重新入队；要使用本次配置还需 sync_documents=true。原始文件保留。',
    false,
  ],
  type: [
    '按模型能力类型筛选，例如 chat、embedding、rerank、vision、asr、tts、ocr；省略时不限定类型。',
    'embedding',
  ],
  available: [
    '是否查询可添加的供应商目录；省略或 false 查询当前空间已配置供应商。',
    true,
  ],
  email: [
    '按完整邮箱精确筛选普通账号，省略时查询全部普通账号。',
    'user@example.com',
  ],
  user: ['按知识库所有者或创建者的邮箱、昵称模糊筛选。', '采购'],
  orderby: ['排序字段，只能使用枚举列出的字段。', 'create_time'],
  desc: ['是否按指定排序字段降序排列；true 降序，false 升序。', true],
  provider_id_or_name: [
    '供应商 ID 或准确名称，从供应商列表取得。',
    'Tongyi-Qianwen',
  ],
  instance_id_or_name: [
    '供应商下的实例 ID 或准确名称，从实例列表取得。',
    'platform',
  ],
  job_id: [
    '批量任务 ID，从提交任务或任务列表响应取得。',
    'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  ],
  'X-RAGFlow-Tenant-ID': [
    '目标工作空间 ID。平台 Key/超管调用不含 dataset_id 的集合接口时必填；单知识库路径自动解析空间，提供时必须一致。普通业务 Key 不用此头切换身份。',
    tenantID,
  ],
};

// Context distinguishes identical wire names with different meanings or JSON types.
// 根据接口及字段位置区分同名但语义、JSON 类型不同的参数。
/** @param {string} name @param {Schema} schema @param {string} path @param {string} position @returns {FieldDoc} */
function fieldDoc(name, schema, path, position) {
  if (name === 'name') {
    if (/\.(embedding|ocr)\.name$/.test(position))
      return [
        '目标空间中已配置的准确模型名称，与 provider、instance 共同定位模型。',
        modelName,
      ];
    if (path.includes('platform-keys'))
      return ['平台 Key 的显示名称，用于辨认用途。', '内部管理平台'];
    if (path.includes('/workspaces'))
      return ['工作空间显示名称。', '采购工作空间'];
    if (path.includes('/documents/'))
      return ['文档显示名称，建议保留文件扩展名。', '采购合同.pdf'];
    return [
      '知识库名称；查询时用于按名称筛选，创建或修改时作为显示名称。',
      '采购知识库',
    ];
  }
  if (name === 'id')
    return position.includes('connectors')
      ? ['已创建的数据连接器 ID。', '88888888888888888888888888888888']
      : fields[path.includes('/documents') ? 'document_id' : 'dataset_id'];
  if (name === 'ids')
    return [
      path.includes('/documents')
        ? '要操作的文档 ID 列表，文档必须属于路径中的知识库。'
        : '要操作或筛选的知识库 ID 列表。查询参数使用逗号分隔，JSON 请求使用数组。',
      schema.type === 'string'
        ? datasetID
        : [path.includes('/documents') ? documentID : datasetID],
    ];
  if (name === 'key_id')
    return path.includes('platform-keys')
      ? ['平台 Key 的数字 ID，从平台 Key 列表取得，不是密钥原文。', '1']
      : [
          '业务 Key 的非敏感指纹 ID，从业务 Key 列表取得，不是 token。',
          'REPLACE_WITH_KEY_FINGERPRINT',
        ];
  if (name === 'question')
    return [
      path.endsWith('keyword_search')
        ? '单个完整字面关键词，与 keywords 二选一；不会按空格拆词，不支持正则表达式。'
        : '用于检索的问题或文本；执行配置的混合检索，不保证完整短语精确匹配。',
      '供应商名称',
    ];
  if (name === 'keywords') {
    if (schema.type === 'array')
      return [
        '多个完整字面关键词，与 question 二选一。每项最多 256 字符，总计 1–20 项。',
        ['供应商名称', '财产描述'],
      ];
    if (path.endsWith('dataset-filter-options'))
      return [
        '选项搜索词，按 kind 指定的字段忽略大小写匹配字面子串；% 和 _ 不作为通配符。',
        '采购',
      ];
    if (path.endsWith('dataset-workspaces'))
      return [
        '工作空间名称、所有者邮箱或昵称的模糊搜索词，也可填写完整工作空间 ID。',
        '采购',
      ];
    return [
      path.includes('/documents') ? '文档名称搜索词。' : '知识库名称搜索词。',
      '采购',
    ];
  }
  if (name === 'kind')
    return path.endsWith('dataset-filter-options')
      ? [
          '下拉选项种类：dataset 知识库、user 用户、workspace 工作空间。',
          'dataset',
        ]
      : [
          '批量任务类型：models 分发模型及默认模型设置；datasets 更新知识库配置或重新解析。使用与类型对应的 models/dataset 参数。',
          'models',
        ];
  if (name === 'models')
    return schema.type === 'array'
      ? [
          '本次要分发的模型定义，1–100 项；不会删除未列出的其他模型。',
          [modelInfo],
        ]
      : [
          'kind=models 时使用的供应商、实例、凭据及模型分发配置。',
          {
            provider: reference.provider,
            instance: reference.instance,
            models: [modelInfo],
          },
        ];
  if (name === 'model_name')
    return [
      '模型在供应商中的准确名称，从模型发现接口取得；数组形式用于批量删除。',
      schema.type === 'array' ? [modelName] : modelName,
    ];
  if (name === 'model_type' && path.endsWith('dataset-models'))
    return [
      '要查询的已配置模型能力：embedding 嵌入模型；ocr 文档识别模型（如 MinerU）。',
      'ocr',
    ];
  if (name === 'model_type')
    return [
      '模型能力类型，如 chat、embedding、rerank、vision、asr、tts、ocr、decision；可用类型以当前字段枚举为准。字符串选择一个类别，数组定义支持的能力；更新实例模型也接受服务端模型类型位掩码整数。',
      schema.type === 'array' ? ['embedding'] : 'embedding',
    ];
  if (name === 'enabled')
    return schema.type === 'integer'
      ? ['文档是否参与业务使用：1 启用，0 停用；不会启动解析。', 1]
      : ['是否启用平台 Key：true 启用，false 停用。', true];
  if (name === 'status')
    return schema.type === 'integer'
      ? ['文档启停状态：1 启用，0 停用；不是解析进度。', 1]
      : ['实例模型状态：active 启用、inactive 停用。', 'active'];
  if (name === 'file')
    return [
      '要上传的本地文件。使用 multipart/form-data 的 file 字段，可重复该字段上传多个文件；示例仅表示文件名，实际需选择文件二进制。',
      ['采购合同.pdf'],
    ];
  if (name === 'parser_config' && schema.type === 'string')
    return [
      '上传时可选的 JSON 字符串，仅保留 table_column_mode 和 table_column_roles 表格列配置，其他字段不会应用；无需覆盖时省略。',
      '{"table_column_mode":"manual","table_column_roles":{}}',
    ];
  if (name === 'targets' && path.endsWith('dataset-models'))
    return [
      '当前勾选的知识库，每项填写 dataset_id，1–1000 项；查询这些知识库所属空间已启用的模型。',
      [{ dataset_id: datasetID }],
    ];
  const result = fields[name];
  if (!result)
    throw new Error(`Missing input documentation: ${path} ${position}`);
  return result;
}

/** @param {Schema} schema @param {Schema} spec @returns {Schema} */
function resolve(schema, spec) {
  return schema.$ref
    ? spec.components.schemas[schema.$ref.split('/').at(-1)]
    : schema;
}

/** @param {Schema} schema @param {Schema} spec @param {string} path @param {string} position @returns {void} */
function describeProperties(schema, spec, path, position) {
  schema = resolve(schema, spec);
  for (const [name, property] of Object.entries(schema.properties || {})) {
    const target = resolve(property, spec);
    const [description, example] = fieldDoc(
      name,
      target,
      path,
      `${position}.${name}`,
    );
    if (!target.description?.startsWith(description)) {
      target.description =
        description +
        (target.description && !description.includes(target.description)
          ? ` ${target.description}`
          : '');
    }
    target.example = example;
    describeProperties(property, spec, path, `${position}.${name}`);
  }
  if (schema.items)
    describeProperties(schema.items, spec, path, `${position}[]`);
}

/** @param {Schema} schema @param {Schema} spec @returns {any} */
function requiredExample(schema, spec) {
  schema = resolve(schema, spec);
  if (Object.hasOwn(schema, 'example')) return schema.example;
  if (schema.type === 'object') {
    return Object.fromEntries(
      (schema.required || []).map((name) => [
        name,
        requiredExample(schema.properties[name], spec),
      ]),
    );
  }
  if (schema.type === 'array') return [requiredExample(schema.items, spec)];
  throw new Error('Missing required field example');
}

// Named scenarios keep mutually exclusive fields out of the same executable request.
// 使用命名示例区分互斥的请求模式，避免生成混在一起而无法执行的请求。
/** @param {Schema} spec @param {string} path @param {string} method @param {Record<string, [string, Schema]>} scenarios @returns {void} */
function examples(spec, path, method, scenarios) {
  const media =
    spec.paths[path][method].requestBody.content['application/json'];
  delete media.example;
  media.examples = Object.fromEntries(
    Object.entries(scenarios).map(([name, [summary, value]]) => [
      name,
      { summary, value },
    ]),
  );
}

/** @param {Schema} source @returns {Schema} */
export function documentInputs(source) {
  // Break shared primitive objects before adding context-specific documentation.
  // 添加上下文相关说明前解除生成器中基本类型对象的共享引用。
  const spec = JSON.parse(JSON.stringify(source));
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const operation of Object.values(methods)) {
      if (operation['x-route-only']) continue;
      for (const parameter of operation.parameters || []) {
        const [description, example] = fieldDoc(
          parameter.name,
          parameter.schema,
          path,
          parameter.in,
        );
        parameter.description = description;
        parameter.example = example;
      }
      for (const [mime, media] of Object.entries(
        operation.requestBody?.content || {},
      )) {
        describeProperties(media.schema, spec, path, 'body');
        if (mime === 'application/json' && !media.example && !media.examples)
          media.example = requiredExample(media.schema, spec);
      }
    }
  }
  const base = '/api/v1/admin/platform/batches';
  const models = {
    request_id: fields.request_id[1],
    kind: 'models',
    targets: [{ user_id: userID }],
    models: {
      provider: reference.provider,
      instance: reference.instance,
      api_key: fields.api_key[1],
      base_url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      overwrite: false,
      models: [modelInfo],
      defaults: { embedding: modelName },
    },
  };
  const datasets = {
    request_id: 'a5b6c7d8-1234-4567-8901-123456789abd',
    kind: 'datasets',
    targets: [{ dataset_id: datasetID }],
    dataset: {
      ocr: fields.ocr[1],
      chunk_size: 512,
      overlap: 10,
      sync_documents: true,
      reparse: false,
    },
  };
  for (const suffix of ['', '/preview'])
    examples(spec, base + suffix, 'post', {
      models: ['分发嵌入模型并设置为默认', models],
      datasets: ['配置 MinerU 并同步文档设置（不重新解析）', datasets],
      reparse: [
        '按当前文档配置重新解析',
        {
          ...datasets,
          request_id: 'a5b6c7d8-1234-4567-8901-123456789abe',
          dataset: { reparse: true },
        },
      ],
    });
  examples(spec, base + '/dataset-models', 'post', {
    ocr: [
      '查询勾选知识库已配置的 OCR 模型',
      { targets: [{ dataset_id: datasetID }], model_type: 'ocr' },
    ],
    embedding: [
      '查询勾选知识库已配置的嵌入模型',
      { targets: [{ dataset_id: datasetID }], model_type: 'embedding' },
    ],
  });
  const provider = base + '/providers/{provider_name}';
  examples(spec, provider + '/models', 'post', {
    builtin: ['仅加载供应商内置模型目录', {}],
    remote: [
      '使用本次表单地址和 Key 发现模型',
      { api_key: fields.api_key[1], base_url: fields.base_url[1] },
    ],
  });
  examples(spec, provider + '/connection/verify', 'post', {
    connection: [
      '测试一个嵌入模型（替换地址、凭据及模型名称）',
      {
        api_key: fields.api_key[1],
        base_url: fields.base_url[1],
        model_info: [modelInfo],
      },
    ],
  });
  const keys = '/api/v1/admin/platform-keys';
  const policy = {
    name: '内部管理平台',
    version: 1,
    enabled: true,
    all_scopes: true,
    scopes: [],
    expires_at: null,
  };
  examples(spec, keys, 'post', {
    permanent: ['永久 Key，允许全部目录接口（默认）', { name: policy.name }],
    scoped: [
      '指定接口并设置到期时间',
      {
        ...policy,
        version: 0,
        all_scopes: false,
        scopes: fields.scopes[1],
        expires_at: '2027-12-31T23:59:59Z',
      },
    ],
  });
  examples(spec, keys + '/{key_id}', 'put', {
    update: ['更新 Key（version 替换为最新值）', policy],
  });
  examples(spec, keys + '/{key_id}/rotate', 'post', {
    rotate: ['重置密钥并保留所列策略（version 替换为最新值）', policy],
  });
  const workspace =
    '/api/v1/admin/platform/users/{user_id}/workspaces/{tenant_id}';
  examples(spec, workspace + '/models/default', 'patch', {
    id: [
      '按目标空间模型 ID 设置默认嵌入模型',
      { model_type: 'embedding', model_id: modelID },
    ],
    name: [
      '按供应商、实例和模型名称设置',
      {
        model_type: 'embedding',
        model_provider: reference.provider,
        model_instance: reference.instance,
        model_name: modelName,
      },
    ],
    clear: ['清除指定类型的默认模型', { model_type: 'embedding' }],
  });
  const instances = workspace + '/providers/{provider_id_or_name}/instances';
  examples(spec, instances, 'post', {
    create: [
      '创建实例及嵌入模型',
      {
        instance_name: 'platform',
        api_key: fields.api_key[1],
        base_url: fields.base_url[1],
        model_info: [modelInfo],
      },
    ],
  });
  examples(spec, instances + '/{instance_id_or_name}', 'put', {
    update: ['保留凭据，替换完整模型列表', { model_info: [modelInfo] }],
  });
  examples(
    spec,
    instances + '/{instance_id_or_name}/models/{model_name}',
    'patch',
    { status: ['启用指定模型', { status: 'active' }] },
  );
  examples(spec, '/api/v1/datasets/keyword_search', 'post', {
    multiple: [
      '同一文件包含全部关键词',
      {
        dataset_ids: [datasetID],
        keywords: ['供应商名称', '财产描述'],
        match_mode: 'all',
        page: 1,
        page_size: 10,
      },
    ],
    single: [
      '查询单个完整关键词',
      {
        dataset_ids: [datasetID],
        question: '供应商名称',
        case_sensitive: true,
      },
    ],
  });
  examples(spec, '/api/v1/datasets/structured_search', 'post', {
    fields: [
      '按字段关键词提取键值对',
      {
        dataset_ids: [datasetID],
        field_keywords: ['供应商名称', '财产描述'],
        page: 1,
        page_size: 10,
      },
    ],
    range: [
      '同一记录同时满足金额及日期范围',
      {
        dataset_ids: [datasetID],
        filters: [
          {
            field: '合同金额',
            operator: 'gte',
            value: '10000',
            value_type: 'number',
          },
          {
            field: '合同金额',
            operator: 'lte',
            value: '50000',
            value_type: 'number',
          },
          {
            field: '登记日期',
            operator: 'gte',
            value: '2026-01-01',
            value_type: 'date',
          },
          {
            field: '登记日期',
            operator: 'lte',
            value: '2026-12-31',
            value_type: 'date',
          },
        ],
      },
    ],
  });
  return spec;
}
