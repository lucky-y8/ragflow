# 本次迁移验证

## 文件编号、records.documents 与 Excel（2026-11-13）

- 关键词片段/文件汇总、结构化记录/覆盖文档、关联 Excel 及关联错误均返回字符串 `initial_reg_cert_no`；测试覆盖文件名首尾编号、前导零、冲突及无编号。PDF 和 Excel 都按同一提取规则精确匹配。
- 当前页记录位于 `records.documents[]`，文件对象直接包含 `fields` 与可选的 `related_excel_files`。同一 PDF 多条记录分别保留，附件只在其第一个条目中返回，没有有效附件时省略此字段。没有记录和附件时 `records.documents` 返回空数组。`coverage.documents` 只保留扫描统计，全局记录分页含义不变。
- 序列化测试覆盖同名文件按 ID 隔离、多条记录不丢失且不覆盖、多 PDF 共享工作簿、仅附件无当前页记录、仅记录无附件、无数据字段省略、空 documents 数组、分页及错误隔离。通过 `custom/test/overlay.mjs` 和 `bash build.sh --test -overlay=… ./custom/httpapi ./custom/apidoc` 验证，两个受影响包及附带 native 测试通过。
- 前端相关 2 个测试集 / 6 项测试通过，覆盖 records.documents、缺省字段和仅附件条目、全局分页、完整 Sheet 显示及文本转义；改动文件 lint 通过。Swagger 和完整响应示例同步使用新层级。
- 临时 API 在 9382 端口读取真实知识库 `9b0c6a573a1943d796743b9333b5ddb0`，返回 5 条 PDF 记录、1 个关联 Excel 和 2 个非空 Sheet。验证 `fields` 直接位于文件对象、编号保留前导零、Excel 与所属 PDF 的 ID 和编号一致、coverage 不包含业务记录或附件。临时验证进程已关闭。
- `bash build.sh --go` 通过，使用 LLD 20；API help 正常输出。9380 由 GoLand 运行，重新运行 `RAGFlow API` 后加载此次接口和嵌入式 Swagger 改动。

## MinerU 合并单元格字段查询（2026-11-13）

- `custom/search` 保留 HTML 单元格的 `colspan` 与实际列宽，支持全宽分区标题及横向字段表单；值只返回一次，续行按列范围对应。跨行归属不明、错列相邻多值、列宽不一致和非法跨度仍拒绝推断。
- 新增回归测试位于 `custom/test/testdata/search/merged_form_test.go`；使用 `custom/test/overlay.mjs` 生成 overlay，通过 `bash build.sh --test -overlay=… ./custom/...` 执行，5 个 custom 包及附带的 native 测试全部通过。更新了不再适用的“合法 colspan 一律拒绝”预期。
- `bash build.sh --go` 构建通过，实际使用 LLD 20；`bin/ragflow_server --api --help` 正常输出（该命令退出码为 1）。
- 新构建在临时本地端口 9382 上访问真实知识库 `9b0c6a573a1943d796743b9333b5ddb0`：字段“转让财产描述”从 0 条变为 1 条，完整值为 147 个字符，与当前切片对应单元格逐字一致；文档、来源切片保持对应，关键词查询仍为 1 条。该文档不再标记 `ambiguous_table`；来源边界及其他非结构化片段仍记录 `missing_source_boundaries` / `unrecognized_text`。
- 本次响应关联 Excel 为空，未将其作为真实附件非空返回验证。未重新解析、改写文档或索引。临时 API 已关闭；9380 主 API 仍由 GoLand 运行，需重新运行该配置以加载本次代码。

## 测试目录调整（2026-11-12）

- 7 个 Go 测试文件、2 个前端测试文件及测试样本已集中到 `custom/test/`；测试断言和业务实现保持不变。
- 当前统一入口为 `bash custom/scripts/check.sh --web`。脚本通过 Go overlay 调用官方 `build.sh --test`，5 个 custom Go 包及附带的 native 测试通过，前端 2 个测试集 / 5 个测试通过，lint 无错误或警告。
- 下文记录的是各功能完成时的验证；目录调整后，单独执行不带 overlay 的 `bash build.sh --test ./custom/...` 不会包含这些自定义测试，请使用上述检查脚本。

## 多关键词扩展（2026-11-12）

- `bash build.sh --test ./custom/...` 通过，覆盖单关键词回归、多关键词文件级 AND/OR、重叠计数和高亮、单元格边界与去重、多字段表格/文本/表单提取、权限范围及关联 Excel。
- 前端输入与关联数据显示共 5 个测试通过；修改文件格式和 lint 检查通过。全项目 TypeScript 仍有 63 项既有报错，`custom/` 无报错。
- Go 编译通过，使用 Clang / LLD 20；API 二进制 help 正常，已重新运行本机 API。
- 浏览器真实查询：包含一个不存在的词时，任一匹配返回 5 条、全部匹配返回 0 条；“财产描述”和“登记”全部匹配命中 5 份文件、16 个片段。多字段“财产描述”和“名称”返回 7 条记录，ID 无重复。JSON 展示可解析，页面无横向溢出。

## v1.0.0 迁移

验证对象为官方 v1.0.0 基础上的 v1.0.0-dev，本目录的新实现和六处接入改动。

- 四个 custom Go 包测试通过。包括 122 个从迁移前测试固定下来的输入/输出场景，以及完整扫描、取消、容量、权限、ES 游标释放、原文件 XLSX/XLS、多 Sheet、关联去重与失败隔离测试。
- 完整 Go 服务原生构建通过，确认官方原文件定位方法和自定义路由接入有效。
- 前端自定义文件 lint 通过；三个关联数据展示测试通过，覆盖空结果、局部分页、文字转义和单个文件失败。
- Vite 生产构建通过。验证时使用 esbuild 压缩并关闭 source map，输出位于忽略目录 custom/runtime/web-build。
- 全仓 TypeScript 检查：官方基线 63 条诊断，当前代码 63 条，新增 0 条。对比在内存中替换入口源码完成，没有覆盖工作区文件。
- 官方统一入口 `bash build.sh --test ./custom/...` 已通过，包括四个 custom 包和该入口附带的 native 单元测试。
- 2026-11-11：复用本机 Go 1.27 缓存，使用 Clang / LLD 20 执行 `bash build.sh --all` 成功。API、Admin、ingestor、syncer 的 help 均正常输出；官方程序的 help 退出码为 1。
- 启动并验证 Go API、Admin、ingestor、syncer、前端，以及 MySQL、Redis、MinIO、Elasticsearch、NATS。API 与 Admin 健康检查中 DB、缓存、搜索、存储、队列均为 ok，前端语言接口为 go。
- 在执行官方数据库迁移前保存完整 SQL 备份；迁移后 9 个知识库、34 份文档及原 API Key 保留。
- 按用户选择新建独立管理账号，验证登录后，通过官方 API 将原账号转为业务用户。两个账号分别验证登录，原业务密码与 API Key 沿用。
- 使用原 API Key 实际查询：关键词“登记”返回 57 条；结构化字段“名称”扫描 254 个切片，返回 48 条、命中 8 份文档，scan_complete 为 true。结构化请求经前端代理发送并返回 HTTP 200 / code 0。
- 本次真实查询关联 Excel 数量为 0。目标 `50000309266600000100_初始登记.pdf` 的既有索引在上述字段查询下未形成匹配记录，coverage 标明 ambiguous_table / missing_source_boundaries / unrecognized_text。因此不能把本次联调称为真实附件非空返回验证；XLSX/XLS 全部非空 Sheet、分页独立关联和读取失败等行为已由 custom 测试覆盖。没有重解析或改写现有文档、索引。
- 本机服务管理脚本通过 Bash 语法检查，重复 start 保持所有已运行服务，健康检查通过；没有自动执行 stop/restart。

迁移前的本地改动已保存在 stash 和 .local-dev/backups 下；本机 .local-dev/last-v100-migration 和 .local-dev/last-v100-stash 记录其位置。样本压缩包保留在 custom/fixtures/zd.zip。

Windows 端绕过代理后，直接访问 http://127.0.0.1:9222/ 与 /admin 均返回 HTTP 200，/api/v1/language 返回 go。最终检查入口 `bash custom/scripts/check.sh --web` 通过。
