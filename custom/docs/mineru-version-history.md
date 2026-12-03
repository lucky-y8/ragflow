# MinerU 各版本差异与官方资料

核对日期为 **2026-11-27**。本文整理自建 MinerU 软件，从早期 `magic-pdf` 的 **0.1.0** 到 **4.2.3**，共 **237 个不同版本号**，含 Alpha、Beta 和早期源码标签。模型名中的「2.5」另有含义，例如 MinerU 3.1.0 软件使用的是 MinerU2.5-Pro 系列模型。确认对接方式时应查服务端软件版本。[官方发布记录](https://github.com/opendatalab/MinerU/releases) · [源码标签](https://github.com/opendatalab/MinerU/tags) · [3.1.0 发布说明](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.0-released)

## PDF OCR 与 RAGFlow 对接速查

| 版本 | 对扫描件和表格的影响 | 自建服务与 RAGFlow 1.0.0 |
|---|---|---|
| **2.2 → 2.5** | 2.2 引入有线表格模型和跨页合并。2.5 更换 VLM，针对旋转表、少线表和长表优化。 | 2.5.4 有同步 `/file_parse`。RAGFlow 的验证还会识别健康响应，FAQ 明列的自建版本从 3.x 起。已有 2.5 服务仅凭 HTTP 200 无法确认接入成功。[2.2.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.2.0-released) · [2.5.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.5.0-released) · [2.5.4 服务源码](https://github.com/opendatalab/MinerU/blob/mineru-2.5.4-released/mineru/cli/fast_api.py) · [RAGFlow FAQ](https://ragflow.io/docs/v1.0.0/faq#how-do-i-use-mineru-to-parse-pdf-documents) |
| **2.6 → 2.7** | 2.6.2 优化 pipeline OCR。2.7 新增 Hybrid，可提取文本 PDF 的原文，也可对扫描件按语言做 OCR。2.7.2 改善跨页表格合并。 | 这一代的主要变化是识别和推理能力。对接 RAGFlow 时仍需核实实际部署的服务接口。[2.6.2](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.2-released) · [2.7.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.0-released) · [2.7.2](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.2-released) |
| **3.0 → 3.4** | 3.0 改善印章、竖排文字及表内公式。3.4.0 把 pipeline OCR 升到 PP-OCRv6。官方报告在 OmniDocBench v1.6 上 OCR 精度指标提升约 11%，OCR 处理速度提升约 100%；这些是官方测试数据。 | RAGFlow FAQ 明列 3.x。当前以扫描版登记 PDF 为主，可优先验证 **3.4.5 + `pipeline` + `ocr`**。3.x 提供 `/file_parse` 和 `/tasks`。这项选型依据是接口与 OCR 更新，登记表字段是否串列仍以实际文件为准。[3.0.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.0-released) · [3.4.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.0-released) · [3.4.5](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.5-released) · [RAGFlow FAQ](https://ragflow.io/docs/v1.0.0/faq#how-do-i-use-mineru-to-parse-pdf-documents) |
| **4.0** | 用 Flash、Basic、Standard、Advanced 四档选择质量。Basic 是基础 OCR 档，Standard 和 Advanced 适合需要更强版面理解的输入。 | RAGFlow FAQ 明列 4.0。客户端探测 `/v1/health`，再上传、创建任务、轮询、下载。`pipeline` 映射为 `basic`。4.0.12 额外增加了任务便捷入口。[4.0 迁移指南](https://opendatalab.github.io/MinerU/reference/migration_4/) · [4.0.12](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.12-released) · [RAGFlow FAQ](https://ragflow.io/docs/v1.0.0/faq#how-do-i-use-mineru-to-parse-pdf-documents) |
| **4.1 → 4.2** | 4.1.6 改进脚注公式并减少重复文字框；4.2.0 可在 WebUI 里点表格或段落回到 PDF 原位置，方便核对串列、漏行。4.2.3 改善单文件超时后的恢复。 | 4.1 将异步流程切换为 `/v1/tasks`。RAGFlow v1.0.0 标签含此协议的实现；4.2.x 在当前部署上的兼容性仍需联测。本文未在你的业务环境运行解析。[4.1 迁移指南](https://opendatalab.github.io/MinerU/reference/migration_4_1/) · [RAGFlow v1.0.0 客户端](https://github.com/infiniflow/ragflow/blob/v1.0.0/internal/entity/models/mineru_v1.go) · [4.2.0](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.2.0-released) · [4.2.3](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.2.3-released) |

## 逐版本索引

[4.x](#mineru-4) · [3.x](#mineru-3) · [2.x](#mineru-2) · [1.x](#mineru-1) · [0.x](#mineru-0)

每行列出该版本有官方证据的主要差异。优先采用对应标签的发行说明；仅给出比较链接、未写摘要或只有源码标签的版本，根据标注的提交差异整理。日期统一使用 UTC，优先取 GitHub Release 发布日，其次取 PyPI 上传日，只有源码标签时取 Git 标签日期。PyPI 链接表示有该版本的发布文件。「首次开源」在项目日志中记为 2024-07-05，更早日期来自仓库保留的开发标签。[官方更新日志](https://opendatalab.github.io/MinerU/reference/changelog/) · [早期软件包](https://pypi.org/project/magic-pdf/#history) · [现行软件包](https://pypi.org/project/mineru/#history)

<a id="mineru-4"></a>

## 4.x（mineru）

### 4.2.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 4.2.3 | 2026-11-16 | 每个文件可单独设执行超时，默认 3600 秒。Router 能回收卡住的 worker 并重启；独立 API 进程由部署平台恢复。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.2.3-released) · [PyPI](https://pypi.org/project/mineru/4.2.3/) |
| 4.2.2 | 2026-11-13 | 已加载的推理引擎加入周期健康检查，能区分暂时不可用和引擎失效；批处理单个损坏文件时可继续处理其余文件。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.2.2-released) · [PyPI](https://pypi.org/project/mineru/4.2.2/) |
| 4.2.1 | 2026-11-11 | 修复文档库分段续读时漏掉本页尾部内容，改善托管进程的重启、清理和 Windows 端口选择。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.2.1-released) · [PyPI](https://pypi.org/project/mineru/4.2.1/) |
| 4.2.0 | 2026-11-10 | WebUI 可在原始 PDF 区域与输出段落、表格之间双向定位，便于核对跨页合并。此版说明列出的复杂 PDF、公式和表格改进含 4.1.x 的累计变更。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.2.0-released) · [PyPI](https://pypi.org/project/mineru/4.2.0/) |

### 4.1.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 4.1.7 | 2026-11-04 | 本地文档库 HTTP 调用增加持久化 Bearer Token；版面检测恢复按类别使用各自的阈值。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.7-released) · [PyPI](https://pypi.org/project/mineru/4.1.7/) |
| 4.1.6 | 2026-11-03 | 修复脚注里的公式和编号丢失，消除同类嵌套文本框造成的重复识别；统一 ONNX 与 Torch 的版面后处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.6-released) · [PyPI](https://pypi.org/project/mineru/4.1.6/) |
| 4.1.5 | 2026-11-03 | 统一相对路径、隐藏路径和 Windows 路径的解析校验，修复 Tasks API 接收特殊文件名的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.5-released) · [PyPI](https://pypi.org/project/mineru/4.1.5/) |
| 4.1.4 | 2026-11-02 | Standard 和 Advanced 在 PDF 文本模式下可用 VLM 识别表格外的行内公式，单个公式识别失败可局部回退。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.4-released) · [PyPI](https://pypi.org/project/mineru/4.1.4/) |
| 4.1.3 | 2026-10-30 | Router 可在线添加、查看、下线远程 worker，支持已有任务跑完再退出；修复反向代理路径前缀和重复文件传输问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.3-released) · [PyPI](https://pypi.org/project/mineru/4.1.3/) |
| 4.1.2 | 2026-10-29 | 硬件诊断并行探测运行环境；CLI 查看帮助或版本时可跳过运行时初始化。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.2-released) · [PyPI](https://pypi.org/project/mineru/4.1.2/) |
| 4.1.1 | 2026-10-29 | 改用实际选中的 CPU/GPU 推荐档位，按 CPU 核数细分可用档位；处理 PDF 异常字体映射残留字符。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.1-released) · [PyPI](https://pypi.org/project/mineru/4.1.1/) |
| 4.1.0 | 2026-10-29 | 异步解析统一到 `/v1/tasks`，替换 4.0 的分步上传与建任务流程；独立同步服务提供 `/v1/file_parse`，改善多平台 GPU 自动加速。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.1.0-released) · [PyPI](https://pypi.org/project/mineru/4.1.0/) |

### 4.0.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 4.0.12 | 2026-10-11 | 自建 API 和 Router 增加 `/v1/tasks`、`/v1/file_parse` 便捷入口，仍与原有 `/v1/parse/jobs` 共用任务 ID。对接时需要区分它和 4.1 的协议。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.12-released) · [PyPI](https://pypi.org/project/mineru/4.0.12/) |
| 4.0.11 | 2026-10-08 | `/v1/models` 改为返回随软件版本变化的虚拟模型 ID；解析质量继续通过 `tier` 选择。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.11-released) · [PyPI](https://pypi.org/project/mineru/4.0.11/) |
| 4.0.10 | 2026-09-29 | 修复通过普通 HTTP 或非 localhost 打开 WebUI 时因浏览器缺少 UUID 接口而导致的预览失败。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.10-released) · [PyPI](https://pypi.org/project/mineru/4.0.10/) |
| 4.0.9 | 2026-09-28 | 改善原生 PDF 英文词间空格和代码间距；允许并发任务共享渲染子进程。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.9-released) · [PyPI](https://pypi.org/project/mineru/4.0.9/) |
| 4.0.8 | 2026-09-27 | 同一 PDF 的多个分析窗口复用渲染会话和文本快照，减少逐字符重组开销。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.8-released) · [PyPI](https://pypi.org/project/mineru/4.0.8/) |
| 4.0.7 | 2026-09-23 | 新增 MHTML/MHT 解析和源文档预览，改善归档内链接和样式还原。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.7-released) · [PyPI](https://pypi.org/project/mineru/4.0.7/) |
| 4.0.6 | 2026-09-22 | 修复缺少行信息的 PDF 文本块整块丢失；WebUI 可分章节预览 EPUB。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.6-released) · [PyPI](https://pypi.org/project/mineru/4.0.6/) |
| 4.0.5 | 2026-09-20 | 统一 ONNX 会话的线程设置，调整结果图片的命名和分辨率处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.5-released) · [PyPI](https://pypi.org/project/mineru/4.0.5/) |
| 4.0.4 | 2026-09-19 | 调整大显存设备的 VLM 显存使用策略，降低推理与加载日志噪声，限定 API 日志级别的作用范围。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.4-released) · [PyPI](https://pypi.org/project/mineru/4.0.4/) |
| 4.0.3 | 2026-09-18 | PDF 解析引入页面矢量几何信息；修复离线启动 VLM 服务仍尝试下载模型的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.3-released) · [PyPI](https://pypi.org/project/mineru/4.0.3/) |
| 4.0.2 | 2026-09-17 | 新增 HTML 源文件预览，修复带 UTF-16/32 字节序标记的页面解码，预览时限制外部图片获取。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.2-released) · [PyPI](https://pypi.org/project/mineru/4.0.2/) |
| 4.0.1 | 2026-09-17 | 远程解析结果可读取 3.x 中间 JSON；新 CLI 移除 `mineru-kit parse --backend` 选项。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.1-released) · [差异](https://github.com/opendatalab/MinerU/compare/mineru-4.0.0-released...mineru-4.0.1-released) · [PyPI](https://pypi.org/project/mineru/4.0.1/) |
| 4.0.0 | 2026-09-16 | 架构变为 Flash、Basic、Standard、Advanced 四档。替换 3.x 按后端选型的方式，引入统一 SDK、自建 V1 服务、本地文档库和新版模型包。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.0.0-released) · [PyPI](https://pypi.org/project/mineru/4.0.0/) |
| 4.0.0a6 | 2026-08-14 | 为轻量和完整模型组合接入 ONNX，将 llama.cpp 接为默认视觉推理后端。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/v4.0.0a6) · [差异](https://github.com/opendatalab/MinerU/compare/v4.0.0a5...v4.0.0a6) · [PyPI](https://pypi.org/project/mineru/4.0.0a6/) |
| 4.0.0a5 | 2026-07-30 | 从 HTML 回填旧版 PDF 中间结果内缺失的文本内容。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/v4.0.0a5) · [差异](https://github.com/opendatalab/MinerU/compare/v4.0.0a4...v4.0.0a5) · [PyPI](https://pypi.org/project/mineru/4.0.0a5/) |
| 4.0.0a4 | 2026-07-27 | 托管解析进程使用独立控制通道，修复启动等待超时误清理仍在工作的服务。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/v4.0.0a4) · [差异](https://github.com/opendatalab/MinerU/compare/v4.0.0a3...v4.0.0a4) · [PyPI](https://pypi.org/project/mineru/4.0.0a4/) |
| 4.0.0a3 | 2026-07-22 | 预览版补充模型下载完成标记，可用定位符读取文档库中的视觉块，并改进本地服务发现与退出。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/v4.0.0a3) · [PyPI](https://pypi.org/project/mineru/4.0.0a3/) |
| 4.0.0a2 | 2026-07-15 | 补充远程使用、API 密钥和版本兼容说明。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/v4.0.0a2) · [差异](https://github.com/opendatalab/MinerU/compare/v4.0.0a1...v4.0.0a2) · [PyPI](https://pypi.org/project/mineru/4.0.0a2/) |
| 4.0.0a1 | 2026-07-14 | 4.0 首个公开 Alpha 标签；发行记录包含并发渲染、损坏页面跳过及图片缓存等开发工作。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/v4.0.0a1) · [PyPI](https://pypi.org/project/mineru/4.0.0a1/) |

<a id="mineru-3"></a>

## 3.x（mineru）

### 3.4.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 3.4.5 | 2026-08-14 | 修复 DOCX 表格含特殊字符时整表丢失，以及 PDF 抽取部分 Unicode 字符时的代理对还原。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.5-released) · [PyPI](https://pypi.org/project/mineru/3.4.5/) |
| 3.4.4 | 2026-07-10 | 改进 PDF 中拉丁和中日韩字体识别，检测偏移叠印造成的重复字符。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.4-released) · [PyPI](https://pypi.org/project/mineru/3.4.4/) |
| 3.4.3 | 2026-07-08 | 修复 DOCX 样式循环继承导致的异常。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.3-released) · [PyPI](https://pypi.org/project/mineru/3.4.3/) |
| 3.4.2 | 2026-07-03 | 统一读取 PDFium 页面对象边界的方式，修复依赖版本间的兼容问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.2-released) · [PyPI](https://pypi.org/project/mineru/3.4.2/) |
| 3.4.1 | 2026-07-03 | 改善 PDF 文本块的字符回填、页眉页脚边界判断，并适配 pdftext 0.7。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.1-released) · [PyPI](https://pypi.org/project/mineru/3.4.1/) |
| 3.4.0 | 2026-06-18 | `pipeline` 的 OCR 升级到 PP-OCRv6，同时优化 OCR 处理、模型下载和本地缓存复用。扫描 PDF 选型可直接关注这一版。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.4.0-released) · [PyPI](https://pypi.org/project/mineru/3.4.0/) |

### 3.3.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 3.3.1 | 2026-06-11 | 官方在此标签集中说明 3.3 系列的 Hybrid 强度参数 `effort` 及 VLM 模型更新；摘要按系列发布。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.3.1-released) · [PyPI](https://pypi.org/project/mineru/3.3.1/) |
| 3.3.0 | 2026-06-11 | Hybrid 增加 `medium`、`high` 两档推理强度，并更新视觉模型；使用图像分析时需要关注高强度档位。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.3.0-released) · [差异](https://github.com/opendatalab/MinerU/compare/mineru-3.2.3-released...mineru-3.3.0-released) · [PyPI](https://pypi.org/project/mineru/3.3.0/) |

### 3.2.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 3.2.3 | 2026-06-04 | 增加上下标检测和输出；PDF 字体使用私用区编码时，可在后处理中回退到 OCR。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.2.3-released) · [PyPI](https://pypi.org/project/mineru/3.2.3/) |
| 3.2.2 | 2026-06-02 | 重写 PDF 时允许跳过损坏页面，改善多任务并发处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.2.2-released) · [PyPI](https://pypi.org/project/mineru/3.2.2/) |
| 3.2.1 | 2026-05-28 | 适配 vLLM 0.21.0，更新 NVIDIA 镜像的 CUDA 基线，增加新架构 GPU 支持。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.2.1-released) · [PyPI](https://pypi.org/project/mineru/3.2.1/) |
| 3.2.0 | 2026-05-26 | 视觉模型更新至 2605 版，简化依赖，改进 Gradio 上传和结果预览。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.2.0-released) · [PyPI](https://pypi.org/project/mineru/3.2.0/) |

### 3.1.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 3.1.15 | 2026-05-19 | 改善 DOCX 表格对齐、XLSX 内部文件兼容和 Office 原文件预览。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.15-released) · [PyPI](https://pypi.org/project/mineru/3.1.15/) |
| 3.1.14 | 2026-05-15 | 调整 PDF 分类及局部文字触发 OCR 的对比度阈值。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.14-released) · [PyPI](https://pypi.org/project/mineru/3.1.14/) |
| 3.1.13 | 2026-05-14 | 修复 Word 列表编号恢复及重新起号，改善 Excel 合并单元格、隐藏单元格处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.13-released) · [PyPI](https://pypi.org/project/mineru/3.1.13/) |
| 3.1.12 | 2026-05-13 | 官方说明提到解析精度改进及错误修复，未逐项列出。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.12-released) · [PyPI](https://pypi.org/project/mineru/3.1.12/) |
| 3.1.11 | 2026-05-09 | 优化 `pipeline` 的表格解析性能。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.11-released) · [PyPI](https://pypi.org/project/mineru/3.1.11/) |
| 3.1.10 | 2026-05-09 | Hybrid/VLM 可异步完成中间 JSON 的后处理，ONNX 增加 CUDA 执行选项。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.10-released) · [PyPI](https://pypi.org/project/mineru/3.1.10/) |
| 3.1.9 | 2026-05-08 | 修复 DOCX 解析问题，发行摘要未列出具体文档类型或触发条件。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.9-released) · [PyPI](https://pypi.org/project/mineru/3.1.9/) |
| 3.1.8 | 2026-05-07 | Router 可并行启动多个 worker；改进竖排文字检测和视觉解析中的图注处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.8-released) · [PyPI](https://pypi.org/project/mineru/3.1.8/) |
| 3.1.7 | 2026-05-06 | 任务处理和结果下载可分别配置超时；新增昇腾多卡 Router 适配，改善多工作表 Markdown 输出。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.7-released) · [PyPI](https://pypi.org/project/mineru/3.1.7/) |
| 3.1.6 | 2026-04-28 | 修复 Office 文档解析问题，官方未进一步区分文件格式。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.6-released) · [PyPI](https://pypi.org/project/mineru/3.1.6/) |
| 3.1.5 | 2026-04-27 | API 客户端改进异步获取模型信息和超时处理，限制 MLX 依赖版本。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.5-released) · [PyPI](https://pypi.org/project/mineru/3.1.5/) |
| 3.1.4 | 2026-04-24 | 增加结果下载超时处理，改进 VLM 输出中图片内容的提取。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.4-released) · [PyPI](https://pypi.org/project/mineru/3.1.4/) |
| 3.1.3 | 2026-04-23 | 改进 Word 和 PowerPoint 内嵌图表的提取与呈现。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.3-released) · [PyPI](https://pypi.org/project/mineru/3.1.3/) |
| 3.1.2 | 2026-04-22 | 修复 Router 模式下单个 PDF 渲染过久导致整个服务异常退出的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.2-released) · [PyPI](https://pypi.org/project/mineru/3.1.2/) |
| 3.1.1 | 2026-04-20 | 缓解昇腾 NPU 推理可能卡住的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.1-released) · [PyPI](https://pypi.org/project/mineru/3.1.1/) |
| 3.1.0 | 2026-04-17 | 加入原生 PPTX、XLSX 解析，更新视觉模型，并发布新的 MinerU Open Source License。商用条款应查此版本的许可证原文。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.1.0-released) · [PyPI](https://pypi.org/project/mineru/3.1.0/) |

### 3.0.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 3.0.9 | 2026-04-07 | 改善表格合并判定，增加异常控制字符、PDF 长宽比及字符量检查。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.9-released) · [PyPI](https://pypi.org/project/mineru/3.0.9/) |
| 3.0.8 | 2026-04-03 | 改进服务进程管理和退出清理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.8-released) · [PyPI](https://pypi.org/project/mineru/3.0.8/) |
| 3.0.7 | 2026-04-01 | 修正 Office 段落文本内多余的换行。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.7-released) · [PyPI](https://pypi.org/project/mineru/3.0.7/) |
| 3.0.6 | 2026-04-01 | 修复段落前后文本被误删，保留 Word 内容控件中的行内文字，改善 Markdown 分隔线转义。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.6-released) · [PyPI](https://pypi.org/project/mineru/3.0.6/) |
| 3.0.5 | 2026-03-31 | 修复 Windows 上 FastAPI 子进程退出和依赖安装，适配新版 FastAPI 的 Swagger 文件上传。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.5-released) · [PyPI](https://pypi.org/project/mineru/3.0.5/) |
| 3.0.4 | 2026-03-30 | CLI 增加启动时预加载 VLM 的选项，可提前承担首次模型加载开销。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.4-released) · [PyPI](https://pypi.org/project/mineru/3.0.4/) |
| 3.0.3 | 2026-03-30 | PDF 渲染改用持久执行器并支持回收。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.3-released) · [PyPI](https://pypi.org/project/mineru/3.0.3/) |
| 3.0.2 | 2026-03-30 | 改善 Unicode 特殊字符的语言判断，为 Hybrid 远程客户端增加本地依赖检查，调整 macOS 默认并发。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-3.0.1-released...mineru-3.0.2-released) · [PyPI](https://pypi.org/project/mineru/3.0.2/) |
| 3.0.1 | 2026-03-29 | 重整 OCR 文本片段的处理逻辑。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.1-released) · [PyPI](https://pypi.org/project/mineru/3.0.1/) |
| 3.0.0 | 2026-03-28 | 新增原生 DOCX、印章文字和表内公式等解析能力；自建服务新增异步 `POST /tasks`，并保留同步 `POST /file_parse`。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-3.0.0-released) · [PyPI](https://pypi.org/project/mineru/3.0.0/) |

<a id="mineru-2"></a>

## 2.x（mineru）

### 2.7.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 2.7.6 | 2026-02-06 | 增加昆仑芯、太初元碁算力平台适配。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.6-released) · [PyPI](https://pypi.org/project/mineru/2.7.6/) |
| 2.7.5 | 2026-02-02 | 修复部分情况下 PDF 渲染超时检测失效、任务可能持续等待的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.5-released) · [PyPI](https://pypi.org/project/mineru/2.7.5/) |
| 2.7.4 | 2026-01-30 | 增加天数智芯、寒武纪算力平台支持。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.4-released) · [PyPI](https://pypi.org/project/mineru/2.7.4/) |
| 2.7.3 | 2026-01-26 | 修复表格与标题的对应问题（#4415）。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.3-released) · [PyPI](https://pypi.org/project/mineru/2.7.3/) |
| 2.7.2 | 2026-01-23 | 优化跨页表格的合并判断，增加海光、燧原、摩尔线程算力适配。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.2-released) · [PyPI](https://pypi.org/project/mineru/2.7.2/) |
| 2.7.1 | 2026-01-06 | 按图片 EXIF 信息校正方向后再做 OCR，更新 pdfminer.six 依赖。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.1-released) · [PyPI](https://pypi.org/project/mineru/2.7.1/) |
| 2.7.0 | 2025-12-30 | 新增 Hybrid 后端，文本型 PDF 可直接提取原文，扫描件可按语言做 OCR；支持自动选择推理引擎。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.7.0-released) · [PyPI](https://pypi.org/project/mineru/2.7.0/) |

### 2.6.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 2.6.8 | 2025-12-15 | 修复通过 vLLM HTTP 解析 PDF 时因响应缺少 `content` 字段而中断的问题（#4189）。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.8-released) · [PyPI](https://pypi.org/project/mineru/2.6.8/) |
| 2.6.7 | 2025-12-12 | 修复 API 使用 Magika 判别文件类型时误判的问题（#4168）。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.7-released) · [PyPI](https://pypi.org/project/mineru/2.6.7/) |
| 2.6.6 | 2025-12-01 | 为自建 API 补充参数说明和文档开关，增加 VLM 后端并发配置。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.6-released) · [PyPI](https://pypi.org/project/mineru/2.6.6/) |
| 2.6.5 | 2025-11-26 | 新增 LMDeploy 推理后端，Windows 可使用该后端加速 VLM。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.5-released) · [PyPI](https://pypi.org/project/mineru/2.6.5/) |
| 2.6.4 | 2025-11-04 | PDF 页面渲染可设置超时，默认 300 秒；ONNX 模型使用的 CPU 线程数可配置。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.4-released) · [PyPI](https://pypi.org/project/mineru/2.6.4/) |
| 2.6.3 | 2025-10-31 | Apple Silicon 新增 MLX 推理后端，用于加速 MinerU2.5 视觉模型。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.3-released) · [PyPI](https://pypi.org/project/mineru/2.6.3/) |
| 2.6.2 | 2025-10-24 | 优化 pipeline 的 OCR 推理和多语种识别，增加实验性中文公式支持；改善连续表格的标题、脚注配对。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.6.2-released) · [PyPI](https://pypi.org/project/mineru/2.6.2/) |
| 2.6.1 | 2025-10-24 | 调整 GPU 显存分配，避免覆盖用户已有的 CPU 线程设置；修正服务端导入。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-2.6.0-released...mineru-2.6.1-released) · [PyPI](https://pypi.org/project/mineru/2.6.1/) |
| 2.6.0 | 2025-10-24 | 调整 OCR 识别和 VLM 初始化参数，加入 GPU 显存使用配置逻辑。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-2.5.4-released...mineru-2.6.0-released) · [PyPI](https://pypi.org/project/mineru/2.6.0/) |

### 2.5.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 2.5.4 | 2025-09-25 | 修复部分 PDF 被当成 Adobe Illustrator 文件导致的解析失败。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.5.4-released) · [PyPI](https://pypi.org/project/mineru/2.5.4/) |
| 2.5.3 | 2025-09-20 | 改善旧款 GPU 的 vLLM 和 pipeline 的 Torch 2.8 兼容性，调低异步 VLM 默认并发以减轻断连。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.5.3-released) · [PyPI](https://pypi.org/project/mineru/2.5.3/) |
| 2.5.2 | 2025-09-19 | 修复 VLM 输出列表条目时的换行格式。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.5.2-released) · [PyPI](https://pypi.org/project/mineru/2.5.2/) |
| 2.5.1 | 2025-09-19 | 修复 VLM 遇到特定输入后持续重复输出的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.5.1-released) · [PyPI](https://pypi.org/project/mineru/2.5.1/) |
| 2.5.0 | 2025-09-19 | 发布 1.2B 视觉模型，分两步识别布局和内容；改进旋转表、无线表和复杂公式。VLM 加速从 SGLang 转向 vLLM，模型权重和部分输出结构发生变化。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.5.0-released) · [PyPI](https://pypi.org/project/mineru/2.5.0/) |

### 2.2.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 2.2.2 | 2025-09-10 | 隔离单个表格识别失败，避免它中断整份文件的解析。此版也是支持早期 0.9B VLM 的最后一个版本。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.2.2-released) · [PyPI](https://pypi.org/project/mineru/2.2.2/) |
| 2.2.1 | 2025-09-08 | 补齐新表格模型的下载清单。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.2.1-released) · [PyPI](https://pypi.org/project/mineru/2.2.1/) |
| 2.2.0 | 2025-09-05 | pipeline 加入有线表格识别模型，并支持跨页表格合并。这一变化与登记表、清单的行列还原直接相关。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.2.0-released) · [PyPI](https://pypi.org/project/mineru/2.2.0/) |

### 2.1.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 2.1.11 | 2025-08-14 | 在 Torch 2.8 及以上暂时关闭不兼容的批量检测，避免明显的性能下降。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.11-released) · [PyPI](https://pypi.org/project/mineru/2.1.11/) |
| 2.1.10 | 2025-08-01 | 修复 pipeline 因版面块重叠而产生错误解析结果的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.10-released) · [PyPI](https://pypi.org/project/mineru/2.1.10/) |
| 2.1.9 | 2025-07-30 | 适配 Transformers 4.54.1。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.9-released) · [PyPI](https://pypi.org/project/mineru/2.1.9/) |
| 2.1.8 | 2025-07-28 | 适配 SGLang 0.4.9.post5。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.8-released) · [PyPI](https://pypi.org/project/mineru/2.1.8/) |
| 2.1.7 | 2025-07-27 | 适配 Transformers 4.54.0。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.7-released) · [PyPI](https://pypi.org/project/mineru/2.1.7/) |
| 2.1.6 | 2025-07-25 | 修复 VLM 处理部分手写文档时表格异常，以及页面旋转后标注框错位。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.6-released) · [PyPI](https://pypi.org/project/mineru/2.1.6/) |
| 2.1.5 | 2025-07-24 | 适配 SGLang 0.4.9 并同步更新 Docker 基础镜像。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.5-released) · [PyPI](https://pypi.org/project/mineru/2.1.5/) |
| 2.1.4 | 2025-07-23 | 降低部分公式识别任务的显存占用，修正图表与标题、脚注的错误匹配。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.4-released) · [PyPI](https://pypi.org/project/mineru/2.1.4/) |
| 2.1.3 | 2025-07-22 | 调整 UniMERNet 公式识别实现，更新该版修复说明。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-2.1.2-released...mineru-2.1.3-released) |
| 2.1.2 | 2025-07-22 | 改进标题匹配、调整推理批量大小，更新容器字体安装。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-2.1.1-released...mineru-2.1.2-released) |
| 2.1.1 | 2025-07-16 | 修复 pipeline 文本块内容丢失与 Linux 缺少字体导致的漏字，完善 Compose 服务启动。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.1-released) · [PyPI](https://pypi.org/project/mineru/2.1.1/) |
| 2.1.0 | 2025-07-04 | 内置 FastAPI 和 Gradio，优化短文档批处理及布局分析；自建解析服务有了随包提供的入口。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.1.0-released) · [PyPI](https://pypi.org/project/mineru/2.1.0/) |

### 2.0.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 2.0.6 | 2025-06-20 | 修复 VLM 遇到无效内容块、不完整表格时中断整份文档的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.0.6-released) · [PyPI](https://pypi.org/project/mineru/2.0.6/) |
| 2.0.5 | 2025-06-17 | 远程 SGLang 客户端可免装本地模型和 Torch，修复同进程使用多个服务地址时仅首个生效的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.0.5-released) · [PyPI](https://pypi.org/project/mineru/2.0.5/) |
| 2.0.4 | 2025-06-17 | 修复多个模型路径复用同一 VLM 实例的问题，补上公式模型的 NPU 初始化支持。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-2.0.3-released...mineru-2.0.4-released) · [PyPI](https://pypi.org/project/mineru/2.0.4/) |
| 2.0.3 | 2025-06-15 | 修复下载全部模型时配置写错、CLI 关闭公式或表格开关无效的问题，适配 SGLang 0.4.7。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.0.3-released) · [PyPI](https://pypi.org/project/mineru/2.0.3/) |
| 2.0.2 | 2025-06-14 | 增加 Compose 配置，修复客户端不必要的 Torch 导入及特殊字符处理。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-2.0.1-released...mineru-2.0.2-released) · [PyPI](https://pypi.org/project/mineru/2.0.2/) |
| 2.0.1 | 2025-06-14 | 可用环境变量指定模型配置文件名，修正下载配置模板的地址。 | [差异](https://github.com/opendatalab/MinerU/compare/mineru-2.0.0-released...mineru-2.0.1-released) · [PyPI](https://pypi.org/project/mineru/2.0.1/) |
| 2.0.0 | 2025-06-13 | 软件包改用 `mineru`；提供 pipeline 和 VLM 两条解析路径，重做模型管理与中间结果格式，移除 PyMuPDF 依赖。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/mineru-2.0.0-released) · [PyPI](https://pypi.org/project/mineru/2.0.0/) |

<a id="mineru-1"></a>

## 1.x（magic-pdf）

### 1.3.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 1.3.12 | 2025-05-24 | 可选 PP-OCRv5 中文识别模型。官方保留原有中文默认模型，并说明 v5 server 的手写识别有改善。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.12-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.12/) |
| 1.3.11 | 2025-05-14 | 适配 Torch 2.7，限定 Python 低于 3.14，并更新 pdfminer.six。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.11-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.11/) |
| 1.3.10 | 2025-04-29 | 允许自定义 LaTeX 公式分隔符，锁定 pdfminer.six 版本。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.10-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.10/) |
| 1.3.9 | 2025-04-27 | 改善公式输出的可渲染性，更新 PDF 文本提取依赖以处理异常文件。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.9-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.9/) |
| 1.3.8 | 2025-04-23 | 默认中文 OCR 模型升级为 PP-OCRv4_server_rec_doc，需更新模型文件。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.8-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.8/) |
| 1.3.7 | 2025-04-22 | 修复 CPU 模式下 OCR 和表格明显变慢，以及表格模型初始化时语言参数未生效。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.7-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.7/) |
| 1.3.6 | 2025-04-21 | 增加 JPEG 输入支持，补充样例和测试。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.6-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.6/) |
| 1.3.5 | 2025-04-17 | 修复与昇腾 Atlas 910B 运行和 DOCX 转 Markdown 有关的问题（#2258、#2260）。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.5-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.5/) |
| 1.3.4 | 2025-04-16 | 减少送入 OCR 检测的无用区域，修复脚注导致的页面阅读顺序错误。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.4-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.4/) |
| 1.3.3 | 2025-04-14 | 修复指定页码调用文档分析时报错及 OCR 文字缺失问题（#2218、#2203）。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.3-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.3/) |
| 1.3.2 | 2025-04-12 | 改善旋转 90 度和超大表格识别、英文单词黏连，降低批量推理内存占用。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.2-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.2/) |
| 1.3.1 | 2025-04-08 | 增加 Python 3.13 支持，修复 Transformers 4.51.0 兼容问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.1-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.1/) |
| 1.3.0 | 2025-04-03 | 重做多 PDF 批处理，移除布局模块对 Detectron2 的依赖；优化显存占用、离线部署和多行公式识别。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.3.0-released) · [PyPI](https://pypi.org/project/magic-pdf/1.3.0/) |

### 1.2.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 1.2.2 | 2025-03-04 | 改进段落切分并更新依赖。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.2.2-released) · [PyPI](https://pypi.org/project/magic-pdf/1.2.2/) |
| 1.2.1 | 2025-03-03 | 修复标点被全半角转换误改、图注匹配错误及个别公式文本块丢失。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.2.1-released) · [PyPI](https://pypi.org/project/magic-pdf/1.2.1/) |
| 1.2.0 | 2025-02-27 | 优化自动判别 PDF 类型的速度，改善带水印页面和多图表页面的标题匹配。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.2.0-released) · [PyPI](https://pypi.org/project/magic-pdf/1.2.0/) |

### 1.1.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 1.1.0 | 2025-01-23 | 升级布局和公式模型，优化 GPU 流水线；使用新模型需要补下载权重。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.1.0-released) · [PyPI](https://pypi.org/project/magic-pdf/1.1.0/) |

### 1.0.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 1.0.1 | 2025-01-10 | 官方称首个正式版。引入 Dataset 接口、自动语言识别，扩展图片及 Office 输入支持。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-1.0.1-released) · [PyPI](https://pypi.org/project/magic-pdf/1.0.1/) |
| 1.0.0 | 2025-01-10 | 增加 Apple Silicon 的 MPS 加速支持，更新表格识别与加速选项说明。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.10.6-released...magic_pdf-1.0.0-released) · [PyPI](https://pypi.org/project/magic-pdf/1.0.0/) |

<a id="mineru-0"></a>

## 0.x（magic-pdf）

### 0.10.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.10.6 | 2024-12-11 | 优化模型初始化，更新用户 API 与结果转换逻辑。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.10.6-released) · [PyPI](https://pypi.org/project/magic-pdf/0.10.6/) |
| 0.10.5 | 2024-12-02 | 调整按行高拆块的阈值，修复文件名及无图片写入器时的异常。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.10.5-released) · [PyPI](https://pypi.org/project/magic-pdf/0.10.5/) |
| 0.10.4 | 2024-11-29 | 改进段落合并时的语言判断与文本拼接。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.10.4-released) · [PyPI](https://pypi.org/project/magic-pdf/0.10.4/) |
| 0.10.3 | 2024-11-29 | 空文本区内有占位字符时可触发补充 OCR，改进倾斜文字与段落拆分处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.10.3-released) · [PyPI](https://pypi.org/project/magic-pdf/0.10.3/) |
| 0.10.2 | 2024-11-27 | 调整文本回填与丢弃块识别的顺序，修复部分区域内容为空。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.10.2-released) · [PyPI](https://pypi.org/project/magic-pdf/0.10.2/) |
| 0.10.1 | 2024-11-25 | Demo 支持批处理 PDF 和显示解析边界框。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.10.1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.10.1/) |
| 0.10.0 | 2024-11-22 | 增加混合 OCR 文本提取，用于原生文字、公式及图片文字混排的 PDF。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.10.0-released) · [PyPI](https://pypi.org/project/magic-pdf/0.10.0/) |

### 0.9.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.9.3 | 2024-11-15 | 接入 RapidTable，改进表格识别速度和资源占用。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.9.3-released) · [PyPI](https://pypi.org/project/magic-pdf/0.9.3/) |
| 0.9.2 | 2024-11-06 | 加入 StructTable-InternVL2-1B 作为表格识别选项。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.9.2-released) · [PyPI](https://pypi.org/project/magic-pdf/0.9.2/) |
| 0.9.1 | 2024-11-06 | 改善列表检测，调整多语言文字及公式的输出格式。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.9.1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.9.1/) |
| 0.9.0 | 2024-11-01 | 重做跨栏、跨页段落拼接、阅读顺序与图注配对，扩展多语言 OCR，并加入 DocLayout-YOLO。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.9.0-released) · [PyPI](https://pypi.org/project/magic-pdf/0.9.0/) |

### 0.8.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.8.1 | 2024-09-12 | 修复图片与脚注、表格与标题的错误配对；同版另有文档更新标签。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.8.1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.8.1/) · [文档更新](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.8.1-update-docs) |
| 0.8.0 | 2024-09-10 | 新增 RAG 接口、按页范围解析及 Docker 部署示例，改进模型复用。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.8.0-released) · [PyPI](https://pypi.org/project/magic-pdf/0.8.0/) |

### 0.7.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.7.1 | 2024-09-02 | 增加 Paddle TableMaster 表格识别选项。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.7.1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.7.1/) |
| 0.7.0b1 | 2024-08-09 | 简化安装，新增表格识别和识别结果检查。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.7.0b1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.7.0b1/) |
| 0.7.0a1 | 2024-08-06 | Alpha 版修复表格识别错误，明确表格识别的默认开关。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.6.2b1-released...magic_pdf-0.7.0a1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.7.0a1/) |

### 0.6.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.6.2b1 | 2024-07-31 | CLI 支持批量输入并复用模型，减少重复加载，优化依赖和报错信息。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.6.2b1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.6.2b1/) |
| 0.6.1 | 2024-07-13 | 调整 Markdown 图片、表格链接后的换行格式。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.6.1-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.6.0-released...magic_pdf-0.6.1-released) · [PyPI](https://pypi.org/project/magic-pdf/0.6.1/) |
| 0.6.0 | 2024-07-12 | 重整模型加载流程，固定 PaddleOCR 依赖以解决兼容问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.6.0-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.13-released...magic_pdf-0.6.0-released) · [PyPI](https://pypi.org/project/magic-pdf/0.6.0/) |

### 0.5.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.5.13 | 2024-07-08 | 修复 fastText 与 NumPy 2 的兼容问题，以及文件路径多次含 `.pdf` 时模型路径不匹配。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.13-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.12-released...magic_pdf-0.5.13-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.13/) |
| 0.5.12 | 2024-06-28 | 整理依赖列表，处理 OpenCV 与 Pillow 的导入。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.12-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.11-released...magic_pdf-0.5.12-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.12/) |
| 0.5.11 | 2024-06-26 | 调整 CI 超时和日志级别，补充项目全景说明。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.11-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.10-released...magic_pdf-0.5.11-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.11/) |
| 0.5.10 | 2024-06-25 | 修复图片输出目录异常，保留输入模型 JSON 的原始数据，更新演示 PDF。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.10-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.9-released...magic_pdf-0.5.10-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.10/) |
| 0.5.9 | 2024-06-20 | 增加可从 Shell 直接运行的命令入口，调整安装配置。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.9-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.8-released...magic_pdf-0.5.9-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.9/) |
| 0.5.8 | 2024-06-20 | 清理未使用参数，更新早期命令行工具。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.8-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.7-released...magic_pdf-0.5.8-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.8/) |
| 0.5.7 | 2024-06-20 | 调整异常字符检测算法。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.7-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.6-released...magic_pdf-0.5.7-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.7/) |
| 0.5.6 | 2024-06-19 | 改善乱码文档识别，改用行级语言信息拼接段落。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.6-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.5-released...magic_pdf-0.5.6-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.6/) |
| 0.5.5 | 2024-06-18 | 修复本地生成 PDF 的文件名，调整 CLI 输出并改动 Paddle 并行处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.5-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.4-released...magic_pdf-0.5.5-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.5/) |
| 0.5.4 | 2024-06-17 | 修订上传 PyPI 的打包发布流程。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.4-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.3-released...magic_pdf-0.5.4-released) · [PyPI](https://pypi.org/project/magic-pdf/0.5.4/) |
| 0.5.3 | 2024-06-17 | 调整 PyPI 上传流程与软件包版本文件。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.2-released...magic_pdf-0.5.3-released) |
| 0.5.2 | 2024-06-17 | 语言识别改用 fast_langdetect，调整 CLI 调用 Paddle 的方式。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.2-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.1-released...magic_pdf-0.5.2-released) |
| 0.5.1 | 2024-06-13 | 适配 PaddleOCR 2.8 及以上，输出版面检测分数并修复段落边界。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.1-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.5.0-released...magic_pdf-0.5.1-released) |
| 0.5.0 | 2024-06-12 | 无外部模型 JSON 时可使用 PaddleOCR 做版面分析。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.5.0-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.28-released...magic_pdf-0.5.0-released) |

### 0.4.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.4.28 | 2024-06-11 | 修复段落边界，允许模型解析路径接收 Paddle 输出。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.28-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.27-released...magic_pdf-0.4.28-released) |
| 0.4.27 | 2024-06-06 | 修复文字与行间公式重叠时部分文字被删除的问题。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.27-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.26-released...magic_pdf-0.4.27-released) |
| 0.4.26 | 2024-06-05 | 将乱码率判定阈值从 0.1 调整为 0.02。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.26-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.25-released...magic_pdf-0.4.26-released) |
| 0.4.25 | 2024-06-04 | 更新 CLI 与软件包版本文件。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.25-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.24-released...magic_pdf-0.4.25-released) |
| 0.4.24 | 2024-06-04 | 更新 CLI 与软件包版本文件。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.24-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.23-released...magic_pdf-0.4.24-released) |
| 0.4.23 | 2024-06-04 | 调整发布工作流。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.23-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.22-released...magic_pdf-0.4.23-released) |
| 0.4.22 | 2024-06-04 | 调整自动化工作流。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.21-released...magic_pdf-0.4.22-released) |
| 0.4.21 | 2024-06-04 | 更新自动化工作流。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.20-released...magic_pdf-0.4.21-released) |
| 0.4.20 | 2024-06-04 | 更新自动化工作流。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.19-released...magic_pdf-0.4.20-released) |
| 0.4.19 | 2024-06-04 | 修改工作流并提交修复，变更说明未注明解析效果。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.18-released...magic_pdf-0.4.19-released) |
| 0.4.18 | 2024-06-04 | 修复版本更新分支的创建及首次推送。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.17-released...magic_pdf-0.4.18-released) |
| 0.4.17 | 2024-06-04 | 版本号更新改走自动创建并合并拉取请求的发布流程。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.16-released...magic_pdf-0.4.17-released) |
| 0.4.16 | 2024-06-04 | 仅更新软件包内记录的版本号。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.15-released...magic_pdf-0.4.16-released) |
| 0.4.15 | 2024-06-04 | 调整发布工作流推送版本文件时所用的凭据配置。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.14-released...magic_pdf-0.4.15-released) |
| 0.4.14 | 2024-06-04 | 修复自动发布脚本中条件分支缺少结束语句的问题。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.13-released...magic_pdf-0.4.14-released) |
| 0.4.13 | 2024-06-04 | 调整 CI 检出分支、历史深度和版本变更的推送条件。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.12-released...magic_pdf-0.4.13-released) |
| 0.4.12 | 2024-06-04 | 修复软件包版本号错误显示为 0.0.0。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.11-released...magic_pdf-0.4.12-released) |
| 0.4.11 | 2024-06-04 | 发布时增加版本文件检查，处理版本文件没有变化的情况。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.10-released...magic_pdf-0.4.11-released) |
| 0.4.10 | 2024-06-04 | 修正自动发布脚本中版本文件的路径。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.9-released...magic_pdf-0.4.10-released) |
| 0.4.9 | 2024-06-04 | 调整软件版本号的更新方式。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.8-released...magic_pdf-0.4.9-released) |
| 0.4.8 | 2024-06-04 | 中间 JSON 增加版本名字段。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.7-released...magic_pdf-0.4.8-released) |
| 0.4.7 | 2024-05-31 | 调整安装脚本和注释。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.7-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.6-released...magic_pdf-0.4.7-released) |
| 0.4.6 | 2024-05-28 | 改按不可打印字符比例判断乱码，修复段落和列表的边界。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.6-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.5-released...magic_pdf-0.4.6-released) |
| 0.4.5 | 2024-05-27 | 升级 PyMuPDF 至 1.24.4，修正列表拼接和参考文献断行。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.5-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.3-released...magic_pdf-0.4.5-released) |
| 0.4.3 | 2024-05-24 | 与 0.4.2 指向同一 Git 提交，两者源码相同。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.3-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.2-released...magic_pdf-0.4.3-released) |
| 0.4.2 | 2024-05-24 | 增加高乱码率页面处理，移除 spaCy 依赖。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.2-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.1-released...magic_pdf-0.4.2-released) |
| 0.4.1 | 2024-05-10 | 支持记录多个内容丢弃原因，调整标题连接和重叠版面块过滤。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.1-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.4.0-released...magic_pdf-0.4.1-released) |
| 0.4.0 | 2024-04-30 | 合并不同解析路径的内容输出逻辑，处理空边界框和公式替换异常。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.4.0-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.37-released...magic_pdf-0.4.0-released) |

### 0.3.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.3.37 | 2024-03-29 | 调整表格在面向自然语言处理的 Markdown 中的拼接方式。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.37-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.36-released...magic_pdf-0.3.37-released) |
| 0.3.36 | 2024-03-29 | 修复模块导入异常。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.36-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.35-released...magic_pdf-0.3.36-released) |
| 0.3.35 | 2024-03-29 | 修复模块导入异常。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.35-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.34-released...magic_pdf-0.3.35-released) |
| 0.3.34 | 2024-03-29 | 修复模块初始化错误。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.34-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.33-released...magic_pdf-0.3.34-released) |
| 0.3.33 | 2024-03-29 | OCR 中间结果可输出多模态和纯文本两种 Markdown，加入表格 LaTeX 处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.33-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.32-released...magic_pdf-0.3.33-released) |
| 0.3.32 | 2024-03-27 | 清理无用字段。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.32-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.31-released...magic_pdf-0.3.32-released) |
| 0.3.31 | 2024-03-27 | 补齐 Python 包初始化文件。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.31-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.30-released...magic_pdf-0.3.31-released) |
| 0.3.30 | 2024-03-27 | 增加多模态 Markdown 拼装，以及文本型 PDF 解析结果向标准结构的转换。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.30-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.29-released...magic_pdf-0.3.30-released) |
| 0.3.29 | 2024-03-26 | 恢复原有处理流水线。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.29-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.28-released...magic_pdf-0.3.29-released) |
| 0.3.28 | 2024-03-26 | 拆分流水线，更新标准格式输出及脚注丢弃处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.28-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.27-released...magic_pdf-0.3.28-released) |
| 0.3.27 | 2024-03-26 | 关闭自动合入表标题的逻辑，调整脚注边界框处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.27-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.26-released...magic_pdf-0.3.27-released) |
| 0.3.26 | 2024-03-26 | 跳过空段落的 Markdown 拼接，修复列表越界，减少默认日志。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.26-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.25-released...magic_pdf-0.3.26-released) |
| 0.3.25 | 2024-03-24 | 更新分段多模态 Markdown 的生成逻辑。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.25-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.24-released...magic_pdf-0.3.25-released) |
| 0.3.24 | 2024-03-24 | OCR 中间结构可导出保留段落的 NLP Markdown。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.24-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.23-released...magic_pdf-0.3.24-released) |
| 0.3.23 | 2024-03-24 | 支持跨页列表连接，并增加分段 OCR 的 NLP Markdown 输出。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.23-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.22-released...magic_pdf-0.3.23-released) |
| 0.3.22 | 2024-03-23 | 调整脚注边界框中间数据的处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.22-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.21-released...magic_pdf-0.3.22-released) |
| 0.3.21 | 2024-03-23 | 在脚注识别中保留临时边界框数据。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.21-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.20-released...magic_pdf-0.3.21-released) |
| 0.3.20 | 2024-03-23 | 调整标题解析调用。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.20-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.19-released...magic_pdf-0.3.20-released) |
| 0.3.19 | 2024-03-22 | 加入标题和脚注处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.19-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.18-released...magic_pdf-0.3.19-released) |
| 0.3.18 | 2024-03-22 | 支持合并跨版面区域的列表。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.18-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.17-released...magic_pdf-0.3.18-released) |
| 0.3.17 | 2024-03-22 | 优化分段及分页 Markdown 输出，按相交面积判断文字行归属。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.17-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.16-released...magic_pdf-0.3.17-released) |
| 0.3.16 | 2024-03-22 | OCR 增加分页 Markdown 输出，更新 PyMuPDF 依赖。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.16-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.15-released...magic_pdf-0.3.16-released) |
| 0.3.15 | 2024-03-21 | 调整文档处理流水线，提交标题未细列步骤。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.15-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.14-released...magic_pdf-0.3.15-released) |
| 0.3.14 | 2024-03-21 | 引入英文黏连长词切分，行间公式、图片和表格单独成行。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.14-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.13-released...magic_pdf-0.3.14-released) |
| 0.3.13 | 2024-03-21 | 减少版面底部漏字，修正方括号文本被误作链接及索引越界。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.13-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.12-released...magic_pdf-0.3.13-released) |
| 0.3.12 | 2024-03-21 | 增加论文列表识别，调整 OCR Markdown 与训练数据提取。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.12-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.11-released...magic_pdf-0.3.12-released) |
| 0.3.11 | 2024-03-19 | 增加跨版面段落连接规则，修正图片路径拼接。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.11-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.10-released...magic_pdf-0.3.11-released) |
| 0.3.10 | 2024-03-18 | OCR 回退完成后修正页面丢弃标记，避免重复判断。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.10-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.9-released...magic_pdf-0.3.10-released) |
| 0.3.9 | 2024-03-18 | 统一文本型 PDF 的输出结构，并给 OCR 丢弃的文本块分类。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.9-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.8-released...magic_pdf-0.3.9-released) |
| 0.3.8 | 2024-03-15 | 调整 scikit-learn 依赖兼容性。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.8-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.7-released...magic_pdf-0.3.8-released) |
| 0.3.7 | 2024-03-15 | 调整 scikit-learn 依赖兼容性。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.7-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.6-released...magic_pdf-0.3.7-released) |
| 0.3.6 | 2024-03-15 | 增加标准格式输出的组装逻辑。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.6-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.5-released...magic_pdf-0.3.6-released) |
| 0.3.5 | 2024-03-15 | 修复空文本块列表引发的越界错误，统一图片存储路径配置。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.5-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.4-released...magic_pdf-0.3.5-released) |
| 0.3.4 | 2024-03-15 | 更新书名生成规则。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.4-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.3-released...magic_pdf-0.3.4-released) |
| 0.3.3 | 2024-03-15 | 支持同一版面区域内分段，修复输出路径拼接。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.3-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.2-released...magic_pdf-0.3.3-released) |
| 0.3.2 | 2024-03-15 | 多模态 Markdown 改用完整图片路径，转义文本里的特殊符号。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.2-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.1-released...magic_pdf-0.3.2-released) |
| 0.3.1 | 2024-03-14 | 增加截图上传 S3，过滤宽或高为零的文本块。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.1-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.3.0-released...magic_pdf-0.3.1-released) |
| 0.3.0 | 2024-03-14 | OCR 结果接入 Spark 流水线，统一内容类型并增加质检字段。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.3.0-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.2.1-released...magic_pdf-0.3.0-released) |

### 0.2.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.2.1 | 2024-03-07 | OCR 解析支持版面分析，修复文本块缺少内容时的异常。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.2.1-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.2.0-released...magic_pdf-0.2.1-released) |
| 0.2.0 | 2024-03-06 | 增加 OCR 解析路径。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.2.0-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.1.4-released...magic_pdf-0.2.0-released) |

### 0.1.x

| 版本 | 日期 | 主要差异 | 官方资料 |
|---|---|---|---|
| 0.1.4 | 2024-03-05 | 打包时从 Git 标签读取版本号。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.1.4-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.1.3-released...magic_pdf-0.1.4-released) |
| 0.1.3 | 2024-03-05 | 调整公式区域与重叠行的处理。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.1.3-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.1.2-released...magic_pdf-0.1.3-released) |
| 0.1.2 | 2024-03-05 | 更新脚注检测逻辑。 | [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.1.1-released...magic_pdf-0.1.2-released) |
| 0.1.1 | 2024-03-04 | 调整依赖版本以适配 Spark 环境。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.1.1-released) · [差异](https://github.com/opendatalab/MinerU/compare/magic_pdf-0.1.0-released...magic_pdf-0.1.1-released) |
| 0.1.0 | 2024-03-04 | 本次可核对的最早源码版本标签，包含打包、依赖和发行流程。 | [发布](https://github.com/opendatalab/MinerU/releases/tag/magic_pdf-0.1.0-released) · [源码](https://github.com/opendatalab/MinerU/tree/magic_pdf-0.1.0-released) |
