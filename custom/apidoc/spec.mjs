// Generate the reviewed API contracts. Runtime-only routes are added by handler.go.
import { writeFileSync } from "node:fs";
import { addPlatformAPI } from "./platform.mjs";
import { documentInputs } from "./inputs.mjs";

const string = { type: "string" };
const integer = { type: "integer" };
const number = { type: "number" };
const boolean = { type: "boolean" };
const object = { type: "object", additionalProperties: true };
const array = (items) => ({ type: "array", items });
const strings = array(string);
const ids = { ...strings, minItems: 1, example: ["替换为真实ID"] };
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const obj = (properties, required = []) => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
});
const textMap = { type: "object", additionalProperties: string };
const keywordCounts = {
  type: "object",
  additionalProperties: { type: "integer", minimum: 0 },
  description: "每个查询关键词的出现次数，未命中为 0。各词次数之和等于同一对象的 occurrences。",
  example: { 转让: 3, 质押: 0 },
};
const registrationNumber = {
  ...string,
  description:
    "取文件名去掉扩展名后、以下划线分隔的首段或末段纯数字编号，保留前导零。没有编号或首尾编号冲突时为空字符串。关联 Excel 与所属 PDF 的编号相同；关联错误取所属 PDF 的编号。",
  example: "01476218000178728497",
};
const model = {
  ...string,
  description:
    "使用 GET /models 查询实际模型。复合名格式为 模型@实例@供应商，必须填写实际存在的实例；两段名称会使用 default 实例。",
  example: "text-embedding-v4@ragflow@Tongyi-Qianwen",
};
const page = { ...integer, minimum: 1, default: 1 };
const pageSize = { ...integer, minimum: 1, maximum: 100, default: 30 };
const query = (name, schema = string, description = "") => ({
  name,
  in: "query",
  required: false,
  schema,
  description,
});
const paging = [query("page", page), query("page_size", pageSize)];
const envelope = (data = {}) =>
  obj(
    {
      code: {
        ...integer,
        description: "0 为成功；非 0 为业务失败，即使 HTTP 状态为 200。",
      },
      message: string,
      data,
      total: integer,
    },
    ["code"],
  );
const jsonBody = (schema, example) => ({
  required: true,
  content: { "application/json": { schema, ...(example ? { example } : {}) } },
});
const schemas = {
  Error: {
    ...envelope(),
    example: {
      code: 102,
      message:
        'model configuration unavailable: instance "default" lookup failed: record not found',
    },
  },
  Dataset: obj({
    id: string,
    name: string,
    embedding_model: model,
    parser_id: string,
    parser_config: object,
    permission: string,
    document_count: integer,
    chunk_count: integer,
    parse_type: integer,
  }),
  Document: obj({
    id: string,
    dataset_id: string,
    name: string,
    size: integer,
    chunk_count: integer,
    token_count: integer,
    progress: number,
    progress_msg: { ...string, description: "进度或失败说明。" },
    latest_ingestion_event: { ...object, nullable: true },
    ingestion_status: {
      ...string,
      enum: [
        "UNSTART",
        "CREATED",
        "SCHEDULED",
        "RUNNING",
        "STOPPING",
        "COMPLETED",
        "STOPPED",
        "FAILED",
      ],
      description: "解析状态。COMPLETED、FAILED、STOPPED 为终态；UNSTART 表示尚未开始。",
    },
    status: {
      ...string,
      enum: ["0", "1"],
      description: "文档启停状态，1 为启用，0 为停用。不能作为解析状态。",
    },
    parser_id: string,
    parser_config: object,
    meta_fields: object,
  }),
  Model: obj({
    model_id: string,
    name: string,
    instance_name: string,
    provider_name: string,
    model_type: string,
    status: string,
  }),
  ProviderInstance: obj({ id: string, instance_name: string, status: string }),
  CreateDataset: {
    ...obj(
      {
        name: { ...string, minLength: 1, maxLength: 255 },
        embedding_model: model,
        parser_config: object,
        language: string,
        permission: { ...string, enum: ["me", "team"] },
        parser_id: string,
        pipeline_id: string,
        pipeline_version_id: string,
        parse_type: {
          ...integer,
          enum: [1, 2],
          description: "1 使用内置解析器 parser_id；2 使用 pipeline_id。",
        },
      },
      ["name"],
    ),
    additionalProperties: false,
  },
  UpdateDataset: obj({
    name: string,
    embedding_model: model,
    description: string,
    avatar: string,
    language: string,
    permission: string,
    parser_id: string,
    parser_config: object,
    pipeline_id: string,
    pipeline_version_id: string,
    parse_type: { ...integer, enum: [1, 2] },
    pagerank: integer,
    connectors: array(obj({ id: string, auto_parse: string })),
  }),
  UpdateDocument: obj({
    name: string,
    parser_id: string,
    parser_config: object,
    meta_fields: object,
    enabled: { ...integer, enum: [0, 1] },
    pipeline_id: string,
    pipeline_version_id: string,
    parse_type: { ...integer, enum: [1, 2] },
  }),
  KeywordRequest: {
    ...obj(
      {
        dataset_ids: ids,
        document_ids: strings,
        question: { ...string, minLength: 1, maxLength: 256 },
        keywords: {
          ...array({ ...string, minLength: 1, maxLength: 256 }),
          minItems: 1,
          maxItems: 20,
          description: "每项为完整字面关键词；去除首尾空白及重复项，不拆分空格或逗号。",
        },
        match_mode: {
          ...string,
          enum: ["any", "all"],
          default: "any",
          description:
            "any 命中任一关键词；all 要求同一文件的可用索引文本中出现所有关键词，可分布在不同片段。仅返回包含关键词的片段。",
        },
        page,
        page_size: { ...pageSize, default: 10 },
        case_sensitive: { ...boolean, default: true },
      },
      ["dataset_ids"],
    ),
    oneOf: [{ required: ["question"] }, { required: ["keywords"] }],
  },
  Filter: obj(
    {
      field: string,
      operator: {
        ...string,
        enum: ["eq", "contains", "gt", "gte", "lt", "lte"],
      },
      value: string,
      value_type: { ...string, enum: ["string", "number", "date"] },
    },
    ["field", "operator", "value", "value_type"],
  ),
  StructuredRequest: {
    ...obj(
      {
        dataset_ids: ids,
        document_ids: strings,
        field_keyword: { ...string, minLength: 1, maxLength: 128 },
        field_keywords: {
          ...array({ ...string, minLength: 1, maxLength: 128 }),
          minItems: 1,
          maxItems: 20,
          description: "返回命中任一字段关键词的字段值；同一记录只返回一次，不跨记录拼接。",
        },
        filters: { ...array(ref("Filter")), minItems: 1, maxItems: 20 },
        page,
        page_size: { ...pageSize, default: 10 },
        case_sensitive: { ...boolean, default: true },
      },
      ["dataset_ids"],
    ),
    oneOf: [
      { required: ["field_keyword"] },
      { required: ["field_keywords"] },
      { required: ["filters"] },
    ],
  },
  Counts: obj({
    occurrences: integer,
    matched_chars: integer,
    keyword_counts: keywordCounts,
  }),
  KeywordChunk: obj({
    id: string,
    document_id: string,
    document_keyword: string,
    initial_reg_cert_no: registrationNumber,
    dataset_id: string,
    content: string,
    highlight: string,
    matched_keywords: {
      ...strings,
      description: "keywords 请求中，本片段实际命中的关键词。",
    },
    positions: array(array(integer)),
    important_keywords: strings,
    image_id: string,
    keyword_stats: ref("Counts"),
    counted_keyword_stats: ref("Counts"),
    source_chunk_ids: strings,
    match_type: string,
    cross_chunk_occurrences: integer,
    similarity: { ...number, nullable: true },
    vector_similarity: { ...number, nullable: true },
    term_similarity: { ...number, nullable: true },
  }),
  KeywordResult: obj({
    total: integer,
    page: integer,
    page_size: integer,
    chunks: array(ref("KeywordChunk")),
    doc_aggs: array(
      obj({
        doc_id: string,
        doc_name: string,
        initial_reg_cert_no: registrationNumber,
        dataset_id: string,
        count: integer,
        occurrences: integer,
        keyword_counts: keywordCounts,
        matched_chars: integer,
        limitations: strings,
      }),
    ),
    keyword_stats: obj({
      keyword: string,
      keywords: strings,
      keyword_counts: keywordCounts,
      match_mode: { ...string, enum: ["any", "all"] },
      occurrences: {
        ...integer,
        description: "对符合匹配方式的文件，按关键词及来源位置计数；不同关键词的重叠命中分别累计。",
      },
      matched_chars: {
        ...integer,
        description: "各关键词命中字符数之和；不同关键词的重叠字符分别累计。",
      },
      matched_documents: integer,
      matched_chunks: integer,
      scanned_chunks: integer,
      scope: string,
      counting_unit: string,
      overlap_deduplicated: boolean,
      complete: boolean,
      limited_documents: integer,
      limitations: strings,
      deduplicated_occurrences: integer,
      cross_chunk_occurrences: integer,
      elapsed_ms: integer,
    }),
  }),
  StructuredDocument: obj({
    id: string,
    document_id: string,
    document_name: string,
    initial_reg_cert_no: registrationNumber,
    dataset_id: string,
    fields: textMap,
    matched_fields: strings,
    source_type: string,
    source_chunk_ids: strings,
    positions: array(array(integer)),
    related_excel_files: {
      ...array(ref("RelatedExcelFile")),
      minItems: 1,
      description: "本 PDF 关联的非空工作簿，无数据时省略。同一 PDF 多条记录仅第一条携带附件。",
    },
    ...Object.fromEntries(
      ["sheet_index", "row_number", "table_index", "block_index"].map((key) => [
        key,
        { ...integer, nullable: true },
      ]),
    ),
  }),
  Coverage: obj({
    scope: string,
    scan_complete: boolean,
    extraction_complete: boolean,
    scanned_chunks: integer,
    extracted_records: integer,
    matched_documents: integer,
    limited_documents: integer,
    elapsed_ms: integer,
    documents: array(
      obj({
        document_id: string,
        document_name: string,
        initial_reg_cert_no: registrationNumber,
        dataset_id: string,
        scanned_chunks: integer,
        extracted_records: integer,
        matched_records: integer,
        invalid_value_records: integer,
        invalid_value_fields: strings,
        limitations: strings,
      }),
    ),
  }),
  RelatedExcelFile: obj({
    pdf_document_id: string,
    document_id: string,
    document_name: string,
    initial_reg_cert_no: registrationNumber,
    sheets: array(obj({ sheet_name: string, rows: array(textMap) })),
  }),
  StructuredResult: obj({
    total: integer,
    page: integer,
    page_size: integer,
    records: obj({ documents: array(ref("StructuredDocument")) }, ["documents"]),
    coverage: ref("Coverage"),
    related_excel_errors: array(
      obj({
        pdf_document_id: string,
        initial_reg_cert_no: registrationNumber,
        document_id: string,
        document_name: string,
        code: string,
        message: string,
      }),
    ),
  }),
  SearchRequest: obj(
    {
      dataset_ids: ids,
      question: { ...string, minLength: 1 },
      document_ids: strings,
      page,
      page_size: pageSize,
      size: integer,
      rerank_candidates_count: integer,
      use_kg: boolean,
      knn_top_k: integer,
      knn_num_candidates: integer,
      cross_languages: strings,
      search_id: string,
      metadata_condition: object,
      meta_data_filter: object,
      rerank_id: string,
      keyword: boolean,
      highlight: boolean,
      similarity_threshold: number,
      keywords_similarity_weight: number,
      vector_similarity_weight: number,
      include_knowledge_compilation: boolean,
      knowledge_compilation_scope: {
        ...string,
        enum: ["dataset", "document", "all"],
      },
    },
    ["dataset_ids", "question"],
  ),
};

const spec = {
  openapi: "3.0.3",
  info: {
    title: "RAGFlow API 接口调试",
    version: "1.0.0-dev",
    description: `[/api/v1/openapi.json](/api/v1/openapi.json)

这里是 RAGFlow Go API 与自定义查询接口：管理模型和知识库、上传并解析文档、检索知识片段，以及进行关键字检索和结构化查询。

### 如何调试
1. 点击 **Authorize**，填入 RAGFlow API Key；只填密钥本身，Swagger UI 自动添加 Bearer 前缀。
2. 展开接口，先阅读用途和参数说明，再点击 **Try it out**。JSON 接口编辑请求体，上传接口选择文件，查询接口填写参数。
3. 点击 **Execute**，查看实际请求 URL、curl、HTTP 状态及响应正文。示例中的知识库、文档和模型名称都要替换为真实值。
4. 红色 * 表示无条件必填。JSON 请求默认展示 **Schema** 字段说明；切换 **Example Value** 查看示例。点击 **Try it out** 后编辑 JSON，文本编辑框内不显示逐字段星号；二选一等条件必填规则以参数说明为准。

### 常用流程
- 文档检索：查询模型与实例 → 创建知识库 → 上传文档 → 提交解析 → 查询解析状态 → 检索知识片段。
- 关键字检索：选择知识库和关键字 → 调用 /api/v1/datasets/keyword_search → 查看命中片段和覆盖范围。
- 结构化查询：选择知识库和字段条件 → 调用 /api/v1/datasets/structured_search → 查看结构化记录及同编号 Excel 的非空 Sheet 数据。

### 鉴权与地址
本页使用 **RAGFlow API Key**，填写 Key 原文即可。授权仅保存在当前页面内存中，刷新页面后需重新填写。

所有请求发送到当前服务的 /api/v1/ 路径；既支持前端代理入口，也支持直连 Go API。系统版本、存活和健康检查无需授权；业务请求继续检查账号和资源权限。

### 响应怎么读
常规业务响应包含 code、message 和 data；**HTTP 200 仍需检查 code，code=0 才表示成功**。健康检查直接返回各依赖状态，存活检查返回 pong，下载接口返回文件流。

上传成功不代表解析完成。通过 **ingestion_status** 判断解析状态，配合 progress、progress_msg 查看进度和失败原因；status 仅表示文档启停。模型名称需使用实际存在的实例，例如 text-embedding-v4@ragflow@Tongyi-Qianwen。

查询记录按服务端分页返回；结构化查询的同编号 Excel 数据不受 records 分页影响。模型、知识库、文档、检索和自定义查询已提供调试契约；“其他路由目录”仅供查阅，尚未补充参数的接口不能在线执行。`,
  },
  servers: [{ url: "/", description: "当前服务（支持前端代理或直连 Go API）" }],
  security: [{ BearerAuth: [] }],
  tags: ["系统", "模型", "知识库", "文档", "检索", "自定义查询", "其他路由目录"].map((name) => ({
    name,
  })),
  paths: {},
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        description: "填写 RAGFlow API Key，自动添加 Bearer 前缀。",
      },
    },
    schemas,
  },
};
function operation(method, path, tag, summary, options = {}) {
  const {
    data = {},
    parameters = [],
    body,
    example,
    description = "",
    public: publicRoute = false,
    responseContent,
  } = options;
  const pathParams = [...path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => ({
    name,
    in: "path",
    required: true,
    schema: string,
  }));
  const entry = {
    tags: [tag],
    summary,
    description,
    operationId: `${method}_${path.replace(/[^a-zA-Z0-9]+/g, "_")}`,
    parameters: [...pathParams, ...parameters],
    ...(body ? { requestBody: body } : {}),
    ...(publicRoute ? { security: [] } : {}),
    responses: {
      200: {
        description: responseContent
          ? "成功响应，格式见下方定义。"
          : "检查响应 code。0 为成功，非 0 为业务失败。",
        content: responseContent || {
          "application/json": {
            schema: envelope(data),
            ...(example ? { example } : {}),
          },
        },
      },
      default: {
        description: "鉴权、权限或服务异常；读取业务 code 和 message。",
        content: { "application/json": { schema: ref("Error") } },
      },
    },
  };
  (spec.paths[path] ||= {})[method] = entry;
}
const root = "/api/v1";
operation("get", `${root}/system/version`, "系统", "查询版本", {
  public: true,
  data: obj({ version: string }),
  example: { code: 0, message: "success", data: { version: "v1.0.0" } },
});
operation("get", `${root}/system/healthz`, "系统", "检查服务健康", {
  public: true,
  description:
    "直接返回依赖状态对象，不使用 code/data 包装。全部正常为 HTTP 200；依赖异常为 HTTP 500。",
  responseContent: {
    "application/json": {
      schema: obj({
        db: string,
        redis: string,
        doc_engine: string,
        storage: string,
        message_queue: string,
        status: string,
      }),
      example: {
        db: "ok",
        redis: "ok",
        doc_engine: "ok",
        storage: "ok",
        message_queue: "ok",
        status: "ok",
      },
    },
  },
});
spec.paths[`${root}/system/healthz`].get.responses["500"] = {
  description: "存在不可用的依赖。",
  content: spec.paths[`${root}/system/healthz`].get.responses["200"].content,
};
operation("get", `${root}/system/ping`, "系统", "检查服务连通性", {
  public: true,
  responseContent: { "text/plain": { schema: string, example: "pong" } },
});
operation("get", `${root}/models`, "模型", "查询当前租户可用模型", {
  data: array(ref("Model")),
  parameters: [query("type", string, "例如 embedding。")],
  description: "先确认模型与实例，再组装 模型@实例@供应商 名称。",
});
operation("get", `${root}/models/default`, "模型", "查询租户默认模型");
operation("get", `${root}/providers`, "模型", "查询模型供应商", {
  data: array(object),
});
operation("get", `${root}/providers/{provider_id_or_name}/instances`, "模型", "查询供应商实例", {
  data: array(ref("ProviderInstance")),
});
operation(
  "get",
  `${root}/providers/{provider_id_or_name}/instances/{instance_id_or_name}/models`,
  "模型",
  "查询实例下的模型",
  { data: array(object) },
);
operation("get", `${root}/datasets`, "知识库", "查询知识库", {
  data: array(ref("Dataset")),
  parameters: [
    ...paging,
    query("id"),
    query("ids", string, "逗号分隔的知识库 UUID。"),
    query("name"),
    query("keywords"),
    query("orderby", { ...string, enum: ["create_time", "update_time"] }),
    query("desc", boolean),
  ],
});
operation("post", `${root}/datasets`, "知识库", "创建知识库", {
  data: ref("Dataset"),
  body: jsonBody(ref("CreateDataset"), {
    name: "示例知识库",
    embedding_model: model.example,
    parse_type: 1,
    parser_id: "general",
    permission: "me",
  }),
  description:
    "不接受 chunk_method 等未知建库字段。使用完整模型引用；成功取得 data.id 后再上传文件。",
});
operation("delete", `${root}/datasets`, "知识库", "删除指定知识库", {
  body: jsonBody(obj({ ids }, ["ids"])),
  description: "删除指定知识库及其数据。请核对 ID 后再执行。此调试表单仅提供按 ID 删除。",
});
operation("get", `${root}/datasets/{dataset_id}`, "知识库", "读取知识库详情", {
  data: ref("Dataset"),
});
operation("put", `${root}/datasets/{dataset_id}`, "知识库", "更新知识库配置", {
  data: ref("Dataset"),
  body: jsonBody(ref("UpdateDataset"), { embedding_model: model.example }),
  description: "已有索引数据时，模型修改可能受业务约束。",
});
operation("get", `${root}/datasets/{dataset_id}/documents`, "文档", "查询文档及解析状态", {
  data: obj({ total: integer, docs: array(ref("Document")) }),
  parameters: [
    ...paging,
    query("id", string, "按文档 ID 查询。"),
    query("keywords"),
    query("orderby", {
      ...string,
      enum: ["create_time", "update_time", "name"],
    }),
  ],
  description:
    "通过 ingestion_status 判断解析结果；不要读取旧 run 字段。progress 为进度，progress_msg 为说明，latest_ingestion_event 为最近事件。",
});
operation("post", `${root}/datasets/{dataset_id}/documents`, "文档", "上传本地文件", {
  data: array(object),
  body: {
    required: true,
    content: {
      "multipart/form-data": {
        schema: obj(
          {
            file: array({ type: "string", format: "binary" }),
            parser_config: {
              ...string,
              description: "可选 JSON 字符串，仅支持上传处理函数允许的表格配置。",
            },
          },
          ["file"],
        ),
      },
    },
  },
  description:
    "使用 multipart/form-data 的 file 字段，可选择多个文件。上传成功后调用 documents/parse 开始解析。",
});
operation("get", `${root}/datasets/{dataset_id}/documents/{document_id}`, "文档", "下载原始文件", {
  responseContent: {
    "application/octet-stream": {
      schema: { type: "string", format: "binary" },
    },
  },
});
operation(
  "patch",
  `${root}/datasets/{dataset_id}/documents/{document_id}`,
  "文档",
  "修改文档配置",
  {
    data: ref("Document"),
    body: jsonBody(ref("UpdateDocument"), { name: "示例文档.pdf" }),
  },
);
operation("delete", `${root}/datasets/{dataset_id}/documents`, "文档", "删除指定文档", {
  body: jsonBody(obj({ ids }, ["ids"])),
  description: "仅删除明确指定的文档；请核对 ID 后执行。",
});
operation("post", `${root}/datasets/{dataset_id}/documents/parse`, "文档", "开始解析文档", {
  body: jsonBody(obj({ document_ids: ids }, ["document_ids"])),
  data: obj({ success_count: integer }),
  description:
    "提交解析任务，返回成功提交数量；不代表解析已完成。随后轮询文档列表的 ingestion_status。解析可能调用已配置的模型服务。",
});
operation("post", `${root}/datasets/{dataset_id}/documents/stop`, "文档", "停止指定文档解析", {
  body: jsonBody(obj({ document_ids: ids }, ["document_ids"])),
  description: "请求停止指定文档的解析，继续查询 ingestion_status 确认最终状态。",
});
operation(
  "post",
  `${root}/datasets/{dataset_id}/documents/batch-update-status`,
  "文档",
  "批量启用或停用文档",
  {
    body: jsonBody(
      obj({ doc_ids: ids, status: { ...integer, enum: [0, 1] } }, ["doc_ids", "status"]),
    ),
    description: "这里的参数名是 doc_ids，status 表示启停；不会启动解析。",
  },
);
for (const path of [`${root}/datasets/search`, `${root}/retrieval`]) {
  operation("post", path, "检索", "跨知识库检索", {
    body: jsonBody(ref("SearchRequest"), {
      dataset_ids: ["替换为知识库ID"],
      question: "供应商名称",
      page: 1,
      page_size: 10,
    }),
    data: obj({
      total: integer,
      chunks: array(object),
      doc_aggs: array(object),
    }),
    description: "使用配置的检索策略，可能调用向量或重排模型。",
  });
}
const singleSearch = structuredClone(schemas.SearchRequest);
delete singleSearch.properties.dataset_ids;
singleSearch.required = ["question"];
operation("post", `${root}/datasets/{dataset_id}/search`, "检索", "查询单个知识库", {
  body: jsonBody(singleSearch, {
    question: "供应商名称",
    page: 1,
    page_size: 10,
  }),
  data: obj({
    total: integer,
    chunks: array(object),
    doc_aggs: array(object),
  }),
});
operation("post", `${root}/datasets/keyword_search`, "自定义查询", "关键字全量检索", {
  body: jsonBody(ref("KeywordRequest"), {
    dataset_ids: ["替换为知识库ID"],
    keywords: ["供应商名称", "财产描述"],
    match_mode: "any",
    page: 1,
    page_size: 10,
    case_sensitive: true,
  }),
  data: ref("KeywordResult"),
  description:
    "question 与 keywords 二选一。keywords 支持 1–20 个完整字面关键词；match_mode=any 命中任一词，all 要求同一文件的可用索引文本包含全部词，可跨片段但不跨文件。每个关键词仍按完整连续文本匹配，不跨 Excel 单元格拼接。统计覆盖全部符合条件的文件，chunks 按页返回且每片段只返回一次；不同词的重叠命中分别计数，高亮合并重叠范围。不调用向量模型或 LLM。来源不完整时查看 keyword_stats.limitations。",
});
operation(
  "post",
  `${root}/datasets/structured_search`,
  "自定义查询",
  "结构化查询及同编号 Excel 关联",
  {
    body: jsonBody(ref("StructuredRequest"), {
      dataset_ids: ["替换为知识库ID"],
      field_keywords: ["供应商名称", "财产描述", "登记日期"],
      page: 1,
      page_size: 10,
      case_sensitive: true,
    }),
    data: ref("StructuredResult"),
    description:
      "field_keyword、field_keywords、filters 三选一。field_keywords 支持 1–20 个字段关键词，返回命中任一关键词的字段，同一记录只返回一次，不跨记录拼接；表格字段按名称包含匹配，横向表单和单列表单要求完整字段名。横向表单支持合法 colspan 和全宽分区标题，续行须占用相同列范围；跨行归属不明或相邻多值不推断，单行最多 256 列。filters 字符串条件支持 eq/contains；数字与日期支持 eq/gt/gte/lt/lte；多个条件在同一记录内执行 AND。文件结果包含字符串 initial_reg_cert_no，读取文件名首段或末段的下划线分隔编号。当前页记录位于 records.documents[]，fields 直接放在文件对象中。同一 PDF 多条记录保留多个条目，不覆盖同名字段；同知识库同编号 XLSX/XLS 的全部非空 Sheet 放在该 PDF 首个条目的 related_excel_files 中，无有效附件时省略此字段。关联覆盖全部命中 PDF；不在当前记录页但有附件的 PDF 追加文件对象，省略 id、fields 等记录属性。coverage.documents 只返回扫描统计。total、page、page_size 维持全局记录分页，附件不计入 total；读取错误返回根层 related_excel_errors，值以字符串返回，保留前导零。",
  },
);

addPlatformAPI(spec);
const documented = documentInputs(spec);
writeFileSync(
  new URL("./openapi.json", import.meta.url),
  JSON.stringify(documented, null, 2) + "\n",
);
const operations = Object.values(documented.paths).flatMap((methods) => Object.values(methods));
process.stdout.write(
  `Generated ${operations.filter((operation) => !operation["x-route-only"]).length} reviewed operations and ${operations.filter((operation) => operation["x-route-only"]).length} route-only entries.\n`,
);
