import { readFileSync } from "node:fs";
import { addBatchAPI } from "./batch.mjs";

// Add the platform control-plane contract with its own credential scheme.
// 为平台管理接口添加独立凭据类型及接口契约。
export function addPlatformAPI(spec) {
  spec.info.description +=
    "\n\n### 平台管理\n平台管理接口使用独立的 PlatformKey 授权，平台 Key 自身的生成/修改需要 AdminSession 超管登录会话。通过同时代理 Go API 和 Go Admin 的入口访问本页；直连 Go API 端口不提供 Admin 路由。";
  const str = { type: "string" };
  const bool = { type: "boolean" };
  const array = (items) => ({ type: "array", items });
  const object = (properties, required = []) => ({
    type: "object",
    properties,
    required,
  });
  const policy = object(
    {
      name: { ...str, minLength: 1, maxLength: 80 },
      version: { type: "integer", minimum: 0 },
      enabled: { ...bool, default: true },
      all_scopes: { ...bool, default: true },
      scopes: array({
        ...str,
        description:
          "Exact METHOD + route template from catalog; colon parameters are literal. Includes provisioning and knowledge APIs.",
      }),
      expires_at: { ...str, format: "date-time", nullable: true },
    },
    ["name", "version", "enabled", "all_scopes", "scopes"],
  );
  spec.tags.push({ name: "平台管理" });
  spec.components.securitySchemes.PlatformKey = {
    type: "http",
    scheme: "bearer",
    description: "Admin 页面生成的平台 Key，可调用已授权的平台管理和知识库接口。",
  };
  spec.components.securitySchemes.AdminSession = {
    type: "http",
    scheme: "bearer",
    description: "超管登录会话，可管理平台 Key 和全用户知识库。",
  };
  const add = (
    method,
    path,
    summary,
    body,
    data = { type: "object", additionalProperties: true },
    extra = {},
  ) => {
    const parameters = [...path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => ({
      name,
      in: "path",
      required: true,
      schema: str,
    }));
    (spec.paths[path] ||= {})[method] = {
      tags: ["平台管理"],
      summary,
      security: [{ PlatformKey: [] }],
      operationId: `platform_${method}_${path.replace(/[^a-zA-Z0-9]+/g, "_")}`,
      description:
        "由 Go Admin 服务提供，使用同时代理 API 与 Admin 的入口地址。仅管理普通账号；target user 必须拥有目标工作空间。HTTP 200 仍检查 code=0。模型配置复用当前 Go 模型接口语义。",
      parameters,
      ...(body
        ? {
            requestBody: {
              required: true,
              content: { "application/json": { schema: body } },
            },
          }
        : {}),
      responses: {
        200: {
          description: "检查业务 code=0。",
          content: {
            "application/json": {
              schema: object({ code: { type: "integer" }, message: str, data }),
            },
          },
        },
        400: { description: "参数错误。" },
        401: { description: "凭据无效、停用或过期。" },
        403: { description: "接口未授权、目标是管理员或工作空间归属不符。" },
        404: { description: "资源不存在。" },
        409: { description: "配置版本冲突或工作空间仍有资源。" },
        500: { description: "内部服务或数据库异常。" },
      },
      ...extra,
    };
  };
  const settings = "/api/v1/admin/platform-keys";
  const state = object({
    ...policy.properties,
    id: { type: "integer" },
    hint: str,
    updated_by: str,
    updated_at: str,
    last_used_at: { ...str, nullable: true },
  });
  const admin = {
    security: [{ AdminSession: [] }],
    description:
      "仅超管登录会话可管理平台 Key。新增使用 version=0；修改、重置、删除使用该 Key 最新 version，冲突返回 409。expires_at 为 UTC 时间或 null（永久）；新增或变更截止时间必须为未来时间，已有过期时间未变化时可保留。完整 token 仅创建和重置时返回。",
  };
  const result = object({
    id: { type: "integer" },
    version: { type: "integer" },
    token: str,
  });
  add(
    "get",
    settings,
    "列出全部平台 Key 和可选接口",
    undefined,
    object({
      keys: array(state),
      catalog: array(object({ id: str, group: str, method: str, path: str })),
    }),
    admin,
  );
  add(
    "post",
    settings,
    "新增独立平台 Key（默认永久、全部目录接口）",
    { ...policy, required: ["name"] },
    result,
    admin,
  );
  add(
    "put",
    settings + "/{key_id}",
    "更新指定平台 Key 名称、启停、有效期和权限",
    policy,
    result,
    admin,
  );
  add(
    "post",
    settings + "/{key_id}/rotate",
    "重置指定平台 Key（不影响其他 Key）",
    policy,
    result,
    admin,
  );
  add(
    "delete",
    settings + "/{key_id}",
    "删除指定平台 Key",
    object({ version: { type: "integer", minimum: 1 } }, ["version"]),
    { nullable: true },
    admin,
  );
  const root = "/api/v1/admin/platform/users";
  const user = object({ id: str, email: str, nickname: str, is_active: str });
  const password = object(
    {
      password: {
        ...str,
        description:
          "RSA PKCS#1 v1.5 encryption using deployment conf/public.pem, then Base64; same contract as Admin account creation.",
      },
    },
    ["password"],
  );
  add(
    "get",
    root,
    "分页查询普通账号",
    undefined,
    object({
      users: array(user),
      total: { type: "integer" },
      page: { type: "integer" },
      page_size: { type: "integer" },
    }),
    {
      parameters: [
        {
          name: "page",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 1000000, default: 1 },
        },
        {
          name: "page_size",
          in: "query",
          schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
        },
        { name: "email", in: "query", schema: str },
      ],
    },
  );
  add(
    "post",
    root,
    "创建普通账号及默认工作空间",
    object({ username: { ...str, format: "email" }, ...password.properties }, [
      "username",
      "password",
    ]),
    user,
  );
  const target = root + "/{user_id}";
  add("get", target, "查询普通账号", undefined, user);
  add(
    "patch",
    target,
    "修改账号昵称",
    object({ nickname: { ...str, maxLength: 100 } }, ["nickname"]),
    user,
  );
  add("delete", target, "删除普通账号（先删除附加工作空间）");
  add("put", target + "/password", "重置普通账号密码", password);
  add("put", target + "/activate", "启用或停用普通账号", object({ active: bool }, ["active"]));
  const workspaces = target + "/workspaces";
  const workspace = workspaces + "/{tenant_id}";
  const name = object({ name: { ...str, minLength: 1, maxLength: 128 } }, ["name"]);
  add(
    "get",
    workspaces,
    "查询账号拥有的工作空间",
    undefined,
    array(object({ id: str, name: str })),
  );
  add("post", workspaces, "创建附加工作空间（模型配置为空）", name);
  add("get", workspace, "读取工作空间");
  add("patch", workspace, "修改工作空间名称", name);
  add("delete", workspace, "删除空附加工作空间并撤销其中业务 Key");
  const keys = workspace + "/keys";
  const issued = object({
    id: { ...str, description: "Non-secret key fingerprint used in URLs." },
    key: object({ token: str, beta: str, user_id: str, tenant_id: str }),
  });
  add(
    "get",
    keys,
    "查询业务 Key 指纹及尾号（不返回原文）",
    undefined,
    array(object({ id: str, hint: str, user_id: str, tenant_id: str })),
  );
  add("post", keys, "创建绑定用户和工作空间的业务 Key", undefined, issued);
  add("delete", keys + "/{key_id}", "撤销业务 Key");
  add("post", keys + "/{key_id}/rotate", "轮换业务 Key 并撤销旧 Key", undefined, issued);
  add(
    "get",
    workspace + "/models",
    "查询可用模型",
    undefined,
    array(object({ id: str, name: str })),
  );
  add("get", workspace + "/models/default", "读取默认模型");
  add(
    "patch",
    workspace + "/models/default",
    "设置或清除默认模型",
    object(
      {
        model_type: str,
        model_id: str,
        model_provider: str,
        model_instance: str,
        model_name: str,
      },
      ["model_type"],
    ),
  );
  const providers = workspace + "/providers";
  add("get", providers, "列出已配置或可用模型提供商", undefined, array({ type: "object" }), {
    parameters: [...workspace.matchAll(/\{([^}]+)\}/g)]
      .map(([, name]) => ({ name, in: "path", required: true, schema: str }))
      .concat([{ name: "available", in: "query", schema: bool }]),
  });
  add("put", providers, "添加模型提供商", object({ provider_name: str }, ["provider_name"]));
  add("get", providers + "/{provider_id_or_name}", "查询模型提供商");
  add("delete", providers + "/{provider_id_or_name}", "删除模型提供商");
  const instances = providers + "/{provider_id_or_name}/instances";
  const model = object(
    {
      model_name: str,
      model_type: array(str),
      max_tokens: { type: "integer" },
      extra: { type: "object", additionalProperties: true },
    },
    ["model_name"],
  );
  const instance = object(
    {
      instance_name: str,
      api_key: { oneOf: [str, { type: "object", additionalProperties: true }] },
      base_url: str,
      region: str,
      model_info: array(model),
    },
    ["instance_name"],
  );
  add("get", instances, "查询模型实例", undefined, array({ type: "object" }));
  add("post", instances, "创建模型实例", instance);
  add(
    "delete",
    instances,
    "删除指定模型实例",
    object({ instances: { ...array(str), minItems: 1 } }, ["instances"]),
  );
  const selected = instances + "/{instance_id_or_name}";
  add("get", selected, "读取模型实例");
  add(
    "put",
    selected,
    "更新模型实例（model_info 为完整保留列表，空数组会清空实例模型）",
    object({ ...instance.properties, clear_api_key: bool }, ["model_info"]),
  );
  add("get", selected + "/models", "查询实例模型", undefined, array({ type: "object" }));
  add("post", selected + "/models", "添加实例模型", model);
  add(
    "patch",
    selected + "/models/{model_name}",
    "更新实例模型",
    object({
      model_id: str,
      status: str,
      max_tokens: { type: "integer" },
      model_type: { oneOf: [str, array(str), { type: "integer" }] },
      extra: { type: "object", additionalProperties: true },
    }),
  );
  add(
    "delete",
    selected + "/models",
    "删除实例模型",
    object({ model_name: array(str) }, ["model_name"]),
  );
  const adminOrPlatform = [{ PlatformKey: [] }, { AdminSession: [] }];
  const query = (name, schema = str) => ({ name, in: "query", schema });
  const pagination = [
    query("page", {
      type: "integer",
      minimum: 1,
      maximum: 1000000,
      default: 1,
    }),
    query("page_size", {
      type: "integer",
      minimum: 1,
      maximum: 100,
      default: 20,
    }),
  ];
  const row = object({
    id: str,
    name: str,
    description: str,
    tenant_id: str,
    workspace_name: str,
    owner_user_id: str,
    owner_email: str,
    created_by: str,
    creator_email: str,
    document_count: { type: "integer" },
    chunk_count: { type: "integer" },
    parser_id: str,
    permission: str,
    create_time: { type: "integer" },
  });
  const inventoryDescription =
    "跨用户分页查询，不返回用户凭据。使用超管登录会话或具有该接口权限的平台 Key；无需 X-RAGFlow-Tenant-ID。由 Go Admin 提供，HTTP 200 时仍检查业务 code。";
  add(
    "get",
    "/api/v1/admin/platform/datasets",
    "查询所有用户的知识库",
    undefined,
    object({
      datasets: array(row),
      total: { type: "integer" },
      page: { type: "integer" },
      page_size: { type: "integer" },
    }),
    {
      security: adminOrPlatform,
      description: inventoryDescription,
      parameters: [
        ...pagination,
        query("keywords"),
        query("user"),
        query("user_id"),
        query("dataset_id"),
        query("tenant_id"),
      ],
    },
  );
  add(
    "get",
    "/api/v1/admin/platform/dataset-workspaces",
    "查询知识库所属工作空间和所有者",
    undefined,
    object({
      workspaces: array(object({ id: str, name: str, owner_user_id: str, owner_email: str })),
      total: { type: "integer" },
      page: { type: "integer" },
      page_size: { type: "integer" },
    }),
    {
      security: adminOrPlatform,
      description: inventoryDescription,
      parameters: [...pagination, query("keywords")],
    },
  );

  add(
    "get",
    "/api/v1/admin/platform/dataset-filter-options",
    "搜索知识库管理筛选选项",
    undefined,
    object({
      options: array(object({ value: str, label: str, description: str })),
      total: { type: "integer" },
      page: { type: "integer" },
      page_size: { type: "integer" },
    }),
    {
      security: adminOrPlatform,
      description:
        inventoryDescription +
        " kind 必填：dataset 按知识库名称/ID 搜索，user 按昵称/邮箱/ID 搜索，workspace 按空间名称/ID及所有者昵称/邮箱搜索。keywords 为忽略大小写的字面子串，% 与 _ 不作为通配符；同名项保留各自 ID，选中后用 dataset_id/user_id/tenant_id 精确筛选知识库列表。",
      parameters: [
        {
          ...query("kind", { ...str, enum: ["dataset", "user", "workspace"] }),
          required: true,
        },
        query("keywords"),
        ...pagination,
      ],
    },
  );

  addBatchAPI(add);

  // The authorization manifest is shared with Go; undocumented payloads remain read-only route entries.
  // 与 Go 共用权限目录；未补齐请求字段的路由仍保留为只读目录项。
  const catalog = JSON.parse(
    readFileSync(new URL("../platform/access/catalog.json", import.meta.url), "utf8"),
  );
  for (const endpoint of catalog) {
    const path = endpoint.path.replace(/[:*]([^/]+)/g, "{$1}");
    const method = endpoint.method.toLowerCase();
    const methods = (spec.paths[path] ||= {});
    const operation = (methods[method] ||= {
      tags: ["其他路由目录"],
      summary: `${endpoint.method} ${path}`,
      "x-route-only": true,
      description:
        "已注册的知识库接口。请求与响应字段尚未补齐，此目录项仅供查阅，在线执行会被拦截。",
      parameters: [...path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => ({
        name,
        in: "path",
        required: true,
        schema: str,
      })),
      responses: { default: { description: "响应格式参见当前处理函数。" } },
    });
    operation.security = [...(operation.security || spec.security || []), ...adminOrPlatform];
    operation.description =
      (operation.description || "") +
      "\n\n平台 Key 需精确授权 `" +
      endpoint.id +
      "`；超管会话也可使用此知识库接口。普通用户和业务 Key 权限保持不变。平台/超管在无 dataset_id 路径参数的接口上必须传 X-RAGFlow-Tenant-ID；单知识库路径自动根据数据库归属确定空间，若同时传入 header 则必须一致。仅切换目标空间身份，业务请求字段、模型要求和返回结构不变。";
    operation.parameters = [
      ...(operation.parameters || []),
      {
        name: "X-RAGFlow-Tenant-ID",
        in: "header",
        required: false,
        schema: str,
        description: "平台 Key/超管调用集合接口时必填；普通业务凭据不使用此 header 切换身份。",
      },
    ];
  }
}
