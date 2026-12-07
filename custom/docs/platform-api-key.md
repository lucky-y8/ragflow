# 平台 API Key 与业务 API Key

## 功能与入口

Admin 侧边栏新增「平台 API Key」，路径 `/admin/platform-key`，沿用现有 Card、表单、按钮、弹窗、颜色和中英文翻译。

系统支持多个平台 Key，列表占满右侧可用宽度。每个 Key 可独立命名、生成、停用、启用、删除、设置过期时间、重新生成，并选择「全部已列出的管理接口」或逐项授权。完整平台 Key 只在生成时返回一次，数据库只存 SHA-256 摘要和尾号；重新生成或删除后该凭据不再接受新请求，在途请求可能完成。其他平台 Key 和业务 Key 不受影响。

有效期提供「7 天」「30 天」「永久」「自定义」：新建默认「永久、允许全部目录接口」，API 创建时省略 `enabled`、`all_scopes`、`expires_at` 同样默认启用、全部目录、永久。显式指定的权限和值会保留。相对有效期从保存时计算；永久保存为 `expires_at=null`；自定义使用浏览器本地时间输入并提交 UTC 时间戳。编辑已有 Key 时保留原权限和截止时间，不自动扩大权限或续期；已过期的 Key 也可改名或停用。

平台接口使用 `Authorization: Bearer <platform_key>`。除账号、工作空间、业务 Key 和模型外，平台 Key 还可以逐项授权当前 Go 知识库相关 API：知识库、文档、解析、切片、检索、元数据、版本、编译产物及自定义查询。普通用户和业务 Key 继续遵循原有权限。

## 两种身份

| 凭据 | 调用范围 | 身份 |
| --- | --- | --- |
| 超管登录会话 | 平台 Key 管理、全用户知识库目录、已列出的知识库 API | 记录真实超管操作人；知识库处理使用目标空间 owner 身份 |
| 平台 Key | 权限目录中已授权的方法和路由，含 `/api/v1/admin/platform/...` 和知识库 API | 平台调用方；知识库操作目标由路径归属或工作空间 header 确定 |
| 业务 API Key | 现有业务 API | Key 绑定的普通用户和工作空间 |

平台 Key 不能生成超管、修改超管账号或修改自身权限。普通业务 Key 和普通登录会话不能管理平台 Key。平台接口不接受客户端传入 role、user_id 等字段来覆盖服务端身份。

## 数据变更与部署

- `custom_platform_key` 表使用自增 `id`，每行一个 Key；字段包括名称、唯一摘要、尾号、启停、权限、有效期、版本、最近使用时间和修改人。
- 数据库迁移会添加 `name`、摘要唯一索引并启用主键自增，保留已存在记录的 ID、摘要、权限和有效期。已有 Key 可继续使用；未命名记录在页面显示为 `Key <id>`。
- 加入现有 Go 数据库迁移清单，随启用数据库迁移的启动流程建表；不会预置平台密钥。未运行迁移时，应先按项目现有流程完成迁移。
- 用户、工作空间、成员关系、业务 Key、模型仍写入现有表，不新增用户体系。
- 批量操作新增 `custom_platform_batch`、`custom_platform_batch_item` 两张表，保存加密请求、任务租约、目标配置快照及逐项执行结果。它们加入 Go 运行时建表清单，使用本次构建启动服务时自动创建，也包含在项目 `ragflow_server --migrate` 清单中。已有用户、模型、知识库表结构不变；本次不需要清空知识库或重建已有向量。
- 批量任务复用系统已有密钥获取流程加密供应商凭据：优先使用 `RAGFLOW_SECRET_KEY`，未设置时使用 Redis/Kvrocks 中持久化的系统密钥，无需额外设置本地专用环境变量。Admin 副本与重启前后需保持该密钥一致；变更密钥或清空其存储会使旧任务无法解密，需要重新提交。任务查询不返回凭据；实际模型凭据仍遵循现有模型表的存储方式。API Key 分发成功只代表配置写入，不表示模型连通性已验证。
- Go API 和 Go Admin 都需要更新到本次构建。Admin 提供新增平台路由；业务 API 鉴权保留并验证业务 Key 的工作空间、账号有效状态和成员关系，避免附加空间的 Key 回落到默认空间。没有有效工作空间/成员关系的旧业务 Key 会被拒绝，需要修正其归属。
- 前端入口应同时代理 `/api/v1/admin/` 到 Go Admin、业务 `/api/v1/` 到 Go API；当前 Vite 和部署代理沿用现有路由。直连 Go API 的端口不能代替 Admin 端口调用平台接口。
- 平台操作日志只记录路由模板、Key ID、配置版本、目标用户/空间和 HTTP 状态，不记录请求体、密钥、模型凭据。复用接口可能通过 HTTP 200 返回非零业务码，调用方仍须检查 `code`。

## 管理接口

### 批量配置与重新解析

用户管理列表勾选普通启用用户，点击「批量分发模型」。供应商搜索、专属配置字段及添加/编辑模型弹窗由 `/user-setting/model` 复制到 `custom/web/admin-batch/model-config/` 后适配，沿用系统控件与中英文翻译。统一填写实例、地址和 Key，添加一个或多个模型及其类型、最大 Token 和能力选项；MinerU 等供应商显示各自配置字段。管理员副本通过平台接口加载供应商目录，预览返回编辑会保留当前草稿，不读取或写入管理员个人模型配置。

默认向各用户同 ID 的默认工作空间补齐缺失配置；勾选覆盖才替换同名实例凭据及本次指定模型。不会删除未列出的模型，也不会自动修改默认模型；按模型类型显式选择「默认模型」才更新对应类型。右侧自动加载内置模型目录，填写有效连接配置后自动从远端刷新，也可点击「加载模型」。支持名称搜索、类型筛选、手动添加及编辑模型；从列表选择最多 100 个模型分发。逐模型「测试连接」和「测试已选模型」复用个人设置页的模型驱动，可能消耗供应商额度。测试使用当前表单配置，不读取已保存用户实例，不创建分发任务，最终确认分发时才写入用户配置。

分发窗口左侧提供「设置默认模型」，复制个人模型设置页的分类表单和可搜索模型树。先选中本次分发的模型，再设置聊天、嵌入、视觉、语音识别、重排、语音合成或决策默认模型；包含 OCR 模型时额外显示 OCR 默认项。清空选择表示保持该类型原设置，预览不会保存；确认分发后，按各用户实际创建的模型 ID 设置默认值。移除分发模型会同步清除其默认选择，修改模型名称会同步更新引用。当前入口随模型分发生效。

全用户知识库列表支持跨页勾选，点击「批量配置 / 重新解析」。可修改嵌入模型、内置解析模板、PDF 解析方式（DeepDOC/纯文本/已配置 OCR 模型）、切片大小及重叠比例。不同空间不能互用模型 UUID，因此以供应商、实例和模型名称逐个空间查找；缺少模型的目标会失败并显示原因。模板 ID 留空保留当前选择；更换模板使用新模板默认参数，再叠加指定字段。

模型配置使用「供应商 → 实例 → 模型名称」三级可搜索下拉，从所选知识库所有者的工作空间加载已配置模型。嵌入配置只列 Embedding，外部 PDF 解析只列 OCR；切换供应商或实例会清空下级选择。每个模型标明覆盖的所选知识库数量，缺少模型的目标在预览时失败；空列表时先分发模型，再点击「刷新已配置模型」。查询接口为 POST `/api/v1/admin/platform/batches/dataset-models`，仅查询配置，不调用模型，也不返回密钥。

- 「同步到已有文档」和「重新解析」是独立选项；只改知识库配置不会重建已有切片。默认同步、默认不重新解析。
- 勾选重新解析后，逐份调用现有解析服务，清理旧解析结果再入队。原文件保留，旧切片、向量和相关检索数据会被替换，完成前检索可能不完整；失败需重试。提交前页面展示目标数、文档数和影响提示。
- 更换已有向量的嵌入模型必须通过原有兼容检查（维度及采样相似度），不兼容或无法检查则失败。此批量功能不绕过检查，也不执行不兼容向量空间的整体迁移；勾选重新解析不改变此限制。
- 预览仅检查归属、模型配置及活动任务；不调用外部模型。执行时重新验证权限和资源归属。预览已在解析的知识库会报错；提交后新增的活动文档解析会跳过。文档被移走或配置快照变化时会失败，要求重新提交，避免使用过时设置。
- 后台任务落数据库，关闭浏览器不停止，重启后可恢复。Admin 逐项提交到原解析队列，实际并发由 ingestor 决定；每批最多 1,000 个配置目标、每个模型分发请求最多 100 个模型，文档清单按 200 条分页读取，进度按 100 条轮转查询。任务详情按页显示。
- 同一个配置目标存在未完成批量任务时拒绝重复提交。相同 `request_id` 和相同请求返回原任务；相同 ID 不同请求返回 409。任务结束后可「重试失败项」，不会重复成功项；已跳过项需要按需另行提交。
- 不是全批次事务：部分用户或文档失败不撤回其他已成功项，单项失败也可能已经完成供应商/模型写入等前置步骤。重试按当前实际配置补齐。
- 超管可查看全部批量任务；平台 Key 只能查看、重试自身创建的任务。执行中再次检查创建人的超管权限或平台 Key 的启用、有效期及批量提交权限，撤销后不再提交后续项目；已经入队的解析不会因此取消。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/v1/admin/platform/batches/providers` | 可用供应商目录，仅公共元数据，不含用户实例或密钥 |
| POST | `/api/v1/admin/platform/batches/providers/:provider_name/models` | 使用表单连接配置加载模型目录 |
| POST | `/api/v1/admin/platform/batches/providers/:provider_name/connection/verify` | 测试一个模型的连接，不保存结果 |
| POST | `/api/v1/admin/platform/batches/preview` | 预览，无配置写入 |
| POST | `/api/v1/admin/platform/batches` | 提交带 `request_id` 的持久化任务 |
| GET | `/api/v1/admin/platform/batches` | 最近 30 个任务 |
| GET | `/api/v1/admin/platform/batches/:job_id?page=1&page_size=20` | 状态汇总及逐项结果 |
| POST | `/api/v1/admin/platform/batches/:job_id/retry` | 重试已结束任务的失败项 |

这些接口同时接受超管会话和已授权的平台 Key，Swagger 位于「平台管理」分组。模型分发目标为 `targets: [{"user_id":"...","tenant_id":"..."}]`，省略空间时使用用户默认空间；知识库任务为 `targets: [{"dataset_id":"..."}]`。完整字段以生成的 OpenAPI 契约为准。

### 平台 Key 自身：仅超管登录会话

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/v1/admin/platform-keys` | 返回 `keys` 列表及公共权限目录 `catalog`，无密钥原文 |
| POST | `/api/v1/admin/platform-keys` | 新增 Key，返回 `id`、`version`、一次明文 `token` |
| PUT | `/api/v1/admin/platform-keys/:key_id` | 保存名称、启停、有效期、权限，不更换密钥 |
| POST | `/api/v1/admin/platform-keys/:key_id/rotate` | 重置指定 Key，返回一次明文 `token` |
| DELETE | `/api/v1/admin/platform-keys/:key_id` | 删除指定 Key，请求体为 `{"version":当前版本}` |

写入请求：

```json
{
  "name": "采购系统",
  "version": 0,
  "enabled": true,
  "all_scopes": false,
  "scopes": ["POST /api/v1/admin/platform/users"],
  "expires_at": null
}
```

首次生成使用 version=0；后续写入使用最新 GET 返回的 version。过期版本返回 HTTP 409，防止多页面互相覆盖。`scopes` 必须来自 `catalog[].id`，采用原样 `METHOD + 空格 + 路由模板`，包括 `:user_id` 等占位符；不能填具体账号 URL、前缀或通配放行规则。`all_scopes=true` 允许当前目录中全部平台管理及知识库接口（后续加入目录的接口也自动包含）。

### 账号：路径前缀 `/api/v1/admin/platform/users`

| 方法及相对路径 | 请求 | 说明 |
| --- | --- | --- |
| GET `/` | 查询参数 page、page_size、email | 默认每页 20，最大 100；email 精确过滤；不返回超管 |
| POST `/` | username、password | username 为邮箱；创建普通账号，自动创建同 ID 默认空间 |
| GET `/:user_id` | 无 | 查询脱敏账号资料 |
| PATCH `/:user_id` | nickname | 修改昵称 |
| DELETE `/:user_id` | 无 | 复用现有账号删除流程；有多个自有空间先返回 409，须先清理附加空间 |
| PUT `/:user_id/password` | password | 复用现有密码重置及会话失效逻辑 |
| PUT `/:user_id/activate` | active 布尔值 | 启停普通账号；停用后业务 Key 拒绝鉴权 |

`password` 沿用当前 Admin 契约：使用部署公钥对密码做 RSA PKCS#1 v1.5 加密，然后 Base64。不是明文，也不是密码哈希。

### 工作空间：前缀 `/users/:user_id/workspaces`，外加平台前缀

- GET：列出用户拥有的空间。
- POST `{"name":"采购空间"}`：创建附加空间、owner 成员关系和根目录。模型配置初始为空，应为该空间配置模型。
- GET `/:tenant_id`：读取空间；PATCH `{"name":"新名称"}` 修改名称。
- DELETE `/:tenant_id`：仅删除空附加空间并撤销其中业务 Key。模型提供商、文件、知识库、其他成员等未清理时返回 409。默认空间随账号删除，不能单独删除。
- 删除前停止向该空间写入；删除接口不提供跨服务在途任务排空功能。
- 路径中的用户必须是目标空间的有效 owner。用户无效、非 owner、空间不存在均不建立业务身份。

### 业务 Key：空间路径后加 `/keys`

| 方法及相对路径 | 返回/行为 |
| --- | --- |
| GET `/` | id（非机密指纹）、hint、user_id、tenant_id；不返回完整 Key |
| POST `/` | `data.id` 及 `data.key.token`、`data.key.beta` 等当前业务 Key 字段 |
| DELETE `/:key_id` | 撤销该业务 Key |
| POST `/:key_id/rotate` | 创建替代 Key 并撤销原 Key，返回新 Key |

`key_id` 使用创建/列表返回的指纹，不能将密钥原文放进 URL。业务 Key 保留当前业务身份权限，不继承平台 Key 的接口授权。

### 模型：空间路径后加 `/providers` 或 `/models`

复用当前 Go 模型服务及字段语义：

- GET `/providers`：当前空间的提供商；`?available=true` 返回可用目录。
- PUT `/providers`：`{"provider_name":"OpenAI"}`。
- GET、DELETE `/providers/:provider_id_or_name`：查询目录详情或删除本空间提供商。
- GET、POST `/providers/:provider_id_or_name/instances`：列出或创建实例。
- GET、PUT `/providers/:provider_id_or_name/instances/:instance_id_or_name`：读取/更新实例。
- DELETE `/providers/:provider_id_or_name/instances`：`{"instances":["实例名"]}`。
- GET、POST `.../instances/:instance_id_or_name/models`：列出或添加实例模型。
- PATCH `.../instances/:instance_id_or_name/models/*model_name`：修改模型配置。
- DELETE `.../instances/:instance_id_or_name/models`：`{"model_name":["模型名"]}`。
- GET `/models`：查询可用模型；GET、PATCH `/models/default` 读取/设置默认模型。

创建实例示例：

```json
{
  "instance_name": "platform",
  "api_key": "替换为模型提供商密钥",
  "base_url": "https://模型服务地址/v1",
  "model_info": []
}
```

PUT 更新实例时 `model_info` 必填，表示更新后需要保留的完整模型列表；未列出的已有模型会删除，空数组会清空实例模型。只修改凭据时也应先查询并提交需要保留的模型列表。清除密钥使用 `clear_api_key:true`。设置默认模型可传 `{"model_type":"chat","model_id":"模型ID"}`；仅传 model_type 清除此类默认模型。实际连接/模型检查与普通模型页面一致。

## Bash 调用示例

以下入口需要已配置 Admin 代理。凭据使用变量，不写入示例或脚本仓库。

```bash
BASE_URL='http://localhost:9222'
read -rsp 'Platform key: ' PLATFORM_KEY; printf '\n'
read -rp 'Target user ID: ' USER_ID

curl --fail-with-body --silent --show-error \
  "$BASE_URL/api/v1/admin/platform/users/$USER_ID/workspaces" \
  -H "Authorization: Bearer $PLATFORM_KEY"

read -rp 'Workspace ID: ' TENANT_ID
curl --fail-with-body --silent --show-error --request POST \
  "$BASE_URL/api/v1/admin/platform/users/$USER_ID/workspaces/$TENANT_ID/keys" \
  -H "Authorization: Bearer $PLATFORM_KEY" \
  -H 'Content-Type: application/json' --data '{}'
```

将返回的 `data.key.token` 保存到业务系统，用它调用现有 `/api/v1/datasets`、检索等业务 API。不要把平台 Key 分发给普通用户或浏览器前端。

## 全用户知识库管理

Admin 侧边栏「知识库管理」（`/admin/datasets`）提供：

- 所有用户的有效知识库分页列表，包含所有者、创建人、工作空间、文档数、切片数；按名称、用户邮箱/昵称、工作空间 ID 筛选。三个筛选框均采用可搜索 Select 交互：直接在选择框内输入，下方展开候选项，展开时加载，输入后延迟 300 毫秒远程模糊搜索，每页 20 项，滚动到底或点击“加载更多”追加下一页；支持清空与失败重试。选中后点击“查询”，使用 ID 精确筛选，同名项目不会混淆。
- 查看详情；新建时搜索并选择目标工作空间，填写名称、描述、可见范围、内置解析方式及可选嵌入模型。
- 编辑名称、描述、可见范围和嵌入模型；保留已有解析方式、流水线和解析参数，模型变更仍受现有服务约束。
- 删除前确认，复用原有知识库删除服务清理文档、对象存储和索引。数据库与对象存储/索引之间不是分布式事务，删除失败须检查返回信息。

页面直接使用超管登录会话，不在浏览器内保存平台 Key。

| 方法和路径 | 参数/用途 |
| --- | --- |
| GET `/api/v1/admin/platform/datasets` | 跨用户知识库目录；page、page_size（最大 100）、keywords（名称）、user（邮箱/昵称）、user_id（所有者或创建人）、tenant_id、dataset_id（精确知识库 ID） |
| GET `/api/v1/admin/platform/dataset-workspaces` | 空间选择器；page、page_size、keywords（空间名、所有者邮箱/昵称或空间 ID） |
| GET `/api/v1/admin/platform/dataset-filter-options` | kind=dataset/user/workspace，keywords、page、page_size；返回 options（value、label、description）及 total |

这三个接口由 **Go Admin** 提供，允许超管登录会话或对应权限的平台 Key，无需目标空间 header。

筛选选项的 keywords 匹配名称、昵称、邮箱或 ID 中的子串，忽略大小写；`%`、`_` 按普通字符匹配。停用账号仍可查询，选项不返回密码、Token 或模型凭据。输入搜索只更新候选项，选中后由列表的“查询”按钮应用；“重置”清除所有筛选。

其他知识库操作直接使用现有 **Go API** 路径，不重复添加 CRUD 接口。平台/超管身份在业务服务之前按以下规则建立：

1. 精确校验 HTTP 方法和已注册路由模板；平台 Key 还检查启停、有效期和 scope。
2. 路径有 `:dataset_id` 时，查询数据库确定其空间；同时传入 `X-RAGFlow-Tenant-ID` 时必须一致，否则 400。
3. 路径没有 `:dataset_id` 时，要求 `X-RAGFlow-Tenant-ID`；缺少返回 400，空间不存在返回 404。
4. 目标空间必须有效且存在唯一有效 owner 成员关系。无需获取 owner 的登录凭据，不生成业务 Key。停用用户的数据仍可由管理员维护；空间无有效 owner 时返回 409。
5. 以该 owner 的业务身份复用原有服务与资源检查。集合查询仍遵循 owner 原有的跨空间可见性，不把 header 当作强制的结果过滤器；需要全用户列表/精确空间过滤时使用 Admin 目录接口。多知识库检索中的所有 ID 仍须对该身份可见。
6. 普通登录会话和业务 Key 不受上述 header 影响；不能借此切换身份。平台 Key 也不能借此调用目录以外的普通 API 或修改自身权限。

本次新增 **71 个已有知识库 API 的授权项**和 **3 个跨用户目录/选项接口**，加上原有 32 个管理接口，共 106 项。原来设置 `all_scopes=true` 的 Key 自动获得新增项；逐项授权的 Key 不自动扩大权限，需要在「平台 API Key」页面勾选并保存。

知识库扩展不新增业务表，也不改动现有 Key 摘要；Go API、Go Admin 和前端需一起更新。已启用的功能、模型、解析资源等业务前置条件仍然适用。

### 平台 Key 调用知识库示例

```bash
# 使用前文设置的 BASE_URL、PLATFORM_KEY、TENANT_ID
curl --fail-with-body --silent --show-error \
  "$BASE_URL/api/v1/admin/platform/datasets?page=1&page_size=20" \
  -H "Authorization: Bearer $PLATFORM_KEY"

curl --fail-with-body --silent --show-error --request POST \
  "$BASE_URL/api/v1/datasets" \
  -H "Authorization: Bearer $PLATFORM_KEY" \
  -H "X-RAGFlow-Tenant-ID: $TENANT_ID" \
  -H 'Content-Type: application/json' \
  --data '{"name":"采购知识库","parse_type":1,"parser_id":"general","permission":"me"}'

# 单知识库路由从 ID 确定所属空间
read -rp 'Dataset ID: ' DATASET_ID
curl --fail-with-body --silent --show-error \
  "$BASE_URL/api/v1/datasets/$DATASET_ID" \
  -H "Authorization: Bearer $PLATFORM_KEY"
```

业务 API 的请求、返回和非零业务码规则保持不变。Swagger 的已有完整契约已添加两种授权及 header 说明；未补全参数的接口继续作为只读路由目录，不将未知参数伪装成可执行契约。

### 知识库权限目录

实际白名单位于 `custom/platform/access/catalog.json`，测试与当前 Go 路由注册结果逐项比对，防止漏项或误放行。每一行都是独立授权项。

| 方法 | 路由 | 分组 |
| --- | --- | --- |
| GET | `/api/v1/datasets` | datasets |
| GET | `/api/v1/datasets/tags/aggregation` | datasets |
| GET | `/api/v1/datasets/:dataset_id` | datasets |
| PUT | `/api/v1/datasets/:dataset_id` | datasets |
| GET | `/api/v1/datasets/:dataset_id/graph` | datasets |
| POST | `/api/v1/datasets/:dataset_id/embedding/check` | datasets |
| POST | `/api/v1/datasets/:dataset_id/documents/batch-update-status` | documents |
| POST | `/api/v1/datasets/:dataset_id/documents/apply-parser-config` | documents |
| GET | `/api/v1/datasets/:dataset_id/compilation/status` | datasets |
| HEAD | `/api/v1/datasets/:dataset_id/artifacts` | datasets |
| GET | `/api/v1/datasets/:dataset_id/artifacts` | datasets |
| GET | `/api/v1/datasets/:dataset_id/artifacts/topics` | datasets |
| GET | `/api/v1/datasets/:dataset_id/artifacts/alteration` | datasets |
| GET | `/api/v1/datasets/:dataset_id/artifacts/graph` | datasets |
| GET | `/api/v1/datasets/:dataset_id/artifacts/:page_type/*slug` | datasets |
| PUT | `/api/v1/datasets/:dataset_id/artifacts/:page_type/*slug` | datasets |
| GET | `/api/v1/datasets/:dataset_id/artifacts/structure` | datasets |
| GET | `/api/v1/datasets/:dataset_id/navigation` | datasets |
| GET | `/api/v1/datasets/:dataset_id/navigation/:name/children` | datasets |
| HEAD | `/api/v1/datasets/:dataset_id/skills` | datasets |
| GET | `/api/v1/datasets/:dataset_id/skills` | datasets |
| DELETE | `/api/v1/datasets/:dataset_id/skills` | datasets |
| GET | `/api/v1/datasets/:dataset_id/skills/:skill_kwd` | datasets |
| DELETE | `/api/v1/datasets/:dataset_id/skills/:skill_kwd` | datasets |
| POST | `/api/v1/datasets` | datasets |
| DELETE | `/api/v1/datasets` | datasets |
| POST | `/api/v1/datasets/search` | retrieval |
| POST | `/api/v1/datasets/:dataset_id/search` | retrieval |
| GET | `/api/v1/datasets/metadata/flattened` | datasets |
| GET | `/api/v1/datasets/:dataset_id/metadata/summary` | datasets |
| GET | `/api/v1/datasets/:dataset_id/ingestions/summary` | documents |
| GET | `/api/v1/datasets/:dataset_id/ingestions` | documents |
| GET | `/api/v1/datasets/:dataset_id/ingestions/:log_id/messages` | documents |
| GET | `/api/v1/datasets/:dataset_id/ingestions/:log_id` | documents |
| GET | `/api/v1/datasets/:dataset_id/metadata/config` | datasets |
| PUT | `/api/v1/datasets/:dataset_id/metadata/config` | datasets |
| GET | `/api/v1/datasets/:dataset_id/documents` | documents |
| POST | `/api/v1/datasets/:dataset_id/documents` | documents |
| GET | `/api/v1/datasets/:dataset_id/documents/:document_id` | documents |
| PATCH | `/api/v1/datasets/:dataset_id/documents/:document_id` | documents |
| DELETE | `/api/v1/datasets/:dataset_id/documents` | documents |
| POST | `/api/v1/datasets/:dataset_id/documents/:document_id/chunks` | chunks |
| GET | `/api/v1/datasets/:dataset_id/documents/:document_id/chunks` | chunks |
| PATCH | `/api/v1/datasets/:dataset_id/documents/:document_id/chunks` | chunks |
| GET | `/api/v1/datasets/:dataset_id/documents/:document_id/chunks/:chunk_id` | chunks |
| POST | `/api/v1/datasets/:dataset_id/chunks` | chunks |
| PATCH | `/api/v1/datasets/:dataset_id/documents/:document_id/chunks/:chunk_id` | chunks |
| POST | `/api/v1/datasets/:dataset_id/documents/parse` | documents |
| POST | `/api/v1/datasets/:dataset_id/documents/stop` | documents |
| GET | `/api/v1/datasets/ingestion/tasks` | documents |
| PUT | `/api/v1/datasets/ingestion/tasks` | documents |
| DELETE | `/api/v1/datasets/ingestion/tasks` | documents |
| DELETE | `/api/v1/datasets/:dataset_id/chunks` | chunks |
| DELETE | `/api/v1/datasets/:dataset_id/documents/:document_id/chunks` | chunks |
| PUT | `/api/v1/datasets/:dataset_id/documents/:document_id/metadata/config` | documents |
| GET | `/api/v1/datasets/:dataset_id/documents/:document_id/structure/graph` | documents |
| GET | `/api/v1/datasets/:dataset_id/documents/:document_id/structure/claims` | documents |
| DELETE | `/api/v1/datasets/:dataset_id/documents/:document_id/structure/graph` | documents |
| POST | `/api/v1/datasets/:dataset_id/metadata/update` | datasets |
| PATCH | `/api/v1/datasets/:dataset_id/documents/metadatas` | documents |
| POST | `/api/v1/datasets/:dataset_id/commits` | datasets |
| GET | `/api/v1/datasets/:dataset_id/commits` | datasets |
| GET | `/api/v1/datasets/:dataset_id/commits/diff` | datasets |
| GET | `/api/v1/datasets/:dataset_id/commits/:commit_id` | datasets |
| GET | `/api/v1/datasets/:dataset_id/commits/:commit_id/files` | datasets |
| GET | `/api/v1/datasets/:dataset_id/commits/:commit_id/tree` | datasets |
| GET | `/api/v1/datasets/:dataset_id/commits/:commit_id/files/:file_id/content` | datasets |
| GET | `/api/v1/datasets/:dataset_id/changes` | datasets |
| POST | `/api/v1/retrieval` | retrieval |
| POST | `/api/v1/datasets/keyword_search` | retrieval |
| POST | `/api/v1/datasets/structured_search` | retrieval |

## 实现与验证位置

- `custom/platform/`：平台 Key、鉴权、账号/空间/业务 Key 管理、模型路由复用，以及批量配置和解析任务。
- `custom/platform/schema/`：平台 Key、批量任务及任务明细表。
- `custom/platform/access/`：共用 Key 校验、知识库路由白名单和目标工作空间身份。
- `custom/web/admin-datasets/`：全用户知识库页面、表单、翻译和服务调用。
- `custom/web/admin-batch/`：用户模型分发、知识库批量配置、任务预览和进度页面。
- `custom/identity/`：业务 Key 工作空间身份校验。
- `custom/web/platform-key/`：Admin 页面、翻译和服务调用。
- `custom/apidoc/platform.mjs`、`custom/apidoc/batch.mjs`：平台管理与批量操作 Swagger 契约，由 `spec.mjs` 合并生成。
- `custom/test/testdata/platform/`、`custom/test/web/platform-key.test.tsx`、`custom/test/web/admin-batch.test.tsx`：真实路由、服务、内存数据库及前端交互测试。
- 主项目只做数据库迁移、Admin 注册、业务 Key 身份解析、前端路由/菜单/样式扫描和 Admin 请求客户端导出的接入修改；已有鉴权测试补充有效空间数据。

Go 测试通过项目 `build.sh --test` 和 custom overlay 执行；无真实外部服务依赖。模型实例测试验证路径归属和实例增删查；真实模型服务的网络连接验证需使用部署环境的实际配置。
