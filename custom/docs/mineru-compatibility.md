# RAGFlow v1.0.0 对自建 MinerU 的版本支持

RAGFlow **v1.0.0 官方 FAQ 明确列出 MinerU 3.x 和 4.0**。同一发行标签的 Go 客户端还实现了 **MinerU 4.1 的 Tasks API**。对于 **2.5.x**，可以找到重合的 PDF 解析接口，但官方 FAQ 没有将其列入支持范围。本文讨论知识库调用自建 MinerU 服务解析 PDF 的场景。版本号指服务端软件版本；视觉模型权重的名称不能用来判断服务端提供哪套 HTTP 接口。[RAGFlow v1.0.0 FAQ](https://ragflow.io/docs/v1.0.0/faq#how-do-i-use-mineru-to-parse-pdf-documents) · [v1.0.0 的 V1 客户端](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_v1.go#L357-L395)

## 版本与接口

| 自建 MinerU 版本 | RAGFlow v1.0.0 的支持依据 | PDF OCR 接入要点 |
|---|---|---|
| 2.5.x，以 2.5.4 为例 | 部分接口兼容。已核对的 2.5.4 发布包在 `mineru/cli/fast_api.py` 中提供 `POST /file_parse` 和 ZIP 输出，但未声明 `/health` 或 `/v1/health`。 | 原版服务可能通过解析接口处理文件，却无法通过 RAGFlow 的「测试连接」。其他 2.x 小版本也需分别核对。[MinerU 2.5.4 官方发布文件](https://pypi.org/project/mineru/2.5.4/#files) · [RAGFlow 连接检查](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_local.go#L120-L217) |
| 3.x | 官方 FAQ 明列。MinerU 3.0 保留了同步 `POST /file_parse`，并增加异步 `POST /tasks`。 | 对于扫描件，可在供应商实例选 `pipeline`，在知识库的 MinerU 解析方法选 `ocr`。Go 知识库解析流程通过 `/file_parse` 获取 ZIP 结果。[RAGFlow FAQ](https://ragflow.io/docs/v1.0.0/faq#how-do-i-use-mineru-to-parse-pdf-documents) · [MinerU 版本说明](https://opendatalab.github.io/MinerU/reference/changelog/) |
| 4.0.x | 官方 FAQ 明列。RAGFlow 使用 V1 的上传、创建解析任务、轮询、下载结果流程。 | 扫描件 OCR 可以选 `basic`。RAGFlow 也会将 `pipeline` 映射为 `basic`。[RAGFlow 后端与 tier 映射](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_config.go#L45-L59) · [v1.0.0 FAQ](https://ragflow.io/docs/v1.0.0/faq#how-do-i-use-mineru-to-parse-pdf-documents) |
| 4.1.x | v1.0.0 标签有对应的实现和协议测试。MinerU 4.1 将异步流程改为 `/v1/tasks`。 | 识别到 4.1 后，客户端走新任务接口，轮询后下载结果。后续版本即使进入同一代码路径，仍需依据实际接口和样本验收。[RAGFlow Tasks 实现](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_v1.go#L705-L766) · [协议测试](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_v1_test.go#L435-L495) · [MinerU 4.1 变更记录](https://opendatalab.github.io/MinerU/reference/changelog/#410) |

## 为什么两个健康接口都返回 200，RAGFlow 仍提示连接失败

模型供应商的「测试连接」先请求 `GET /v1/health`，再按需请求 `GET /health`。对于成功响应，RAGFlow 还会读取 JSON，检查 `status` 是否为 `ok`、`healthy`，或是否有非空的字符串 `version`。网关首页、登录页或普通探活文本即使返回 HTTP 200，也会验证失败。[连接检查及响应判定](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_local.go#L120-L217)

实际解析 PDF 时，客户端根据 `/v1/health` 选择接口。收到 **404 或 405** 才转入旧的 `/file_parse` 流程。如果网关把不存在的路径改写为 **200**，客户端会尝试 V1 接口。现场截图已经显示两个探针均返回 200，但仅凭状态码无法确定响应来自哪个服务。应从 RAGFlow 所在网络核对响应正文、实际服务端口，以及 MinerU 的 `/docs` 或 `/openapi.json` 公布的接口，再用一份扫描 PDF 验证切片中的文字和表格。[协议探测](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_v1.go#L159-L198) · [知识库 PDF 解析分流](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/ingestion/component/pdf_vision_dispatch.go#L658-L686)

核对日期为 2026-11-26。项目 `v1.0.0-dev` 当前提交 `4918a52f4` 与官方标签在本文涉及的 Go 连接检查、PDF 解析分流和 V1 客户端上相同。本文依据发行文档、发布包和源码；现场集群各版本的端到端 OCR 效果仍需用实际样本验证。
