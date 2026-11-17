# RAGFlow Swagger / OpenAPI

- 在线调试：`http://localhost:9222/api/v1/docs/`
- OpenAPI JSON：`http://localhost:9222/api/v1/openapi.json`
- 直连 Go API 时将端口换成 `9380`。文档页面与 JSON 无需登录；业务请求继续使用原有鉴权及权限校验。

在 Authorize 的 BearerAuth 中填写 RAGFlow API Key 原文，不加 Bearer 前缀。授权只保存在当前页面内存中。页面不会自动发起业务请求；点击 Execute 才会调用接口。

页面沿用 MaaS RAG 文档的布局：浅灰背景、居中的 Swagger 内容、分节调试说明、默认展开的接口分组，以及默认展示 Schema 的参数面板。首页同时提供 OpenAPI JSON 链接，支持下载后导入调试工具。

`spec.mjs` 维护已核对的系统、模型、知识库、文档、检索和自定义查询契约，执行 `node custom/apidoc/spec.mjs` 更新嵌入的 `openapi.json`。其他实际注册的 Go API 由路由表补充到“其他路由目录”，尚无字段契约的目录项禁止从页面执行。修改接口时同步更新契约与示例。

文档重点区分 HTTP 状态与业务 `code`、模型实例名、文档启停 `status` 与解析 `ingestion_status`。MaaS 的 `/v1/ragflow/wait` 等接口属于调用方，不在 RAGFlow 文档中。

Swagger UI 5.34.1 资源复用本机已有的 `swagger-ui-dist@5.34.1` 文件，来源为 https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.34.1/ ，原始许可证与声明保留在 `assets/LICENSE`、`assets/NOTICE`。资源使用 Go embed 随二进制发布，运行时不访问 CDN 或外部校验器。
