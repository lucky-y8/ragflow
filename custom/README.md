# 自定义搜索（v1.0.0-dev）

本目录包含关键词全量检索、结构化字段查询，以及结构化查询命中 PDF 后的同编号 Excel 关联。后端直接接入 v1.0.0 的 Go API，使用现有登录/API Key 鉴权、数据库权限和对象存储。

## 目录

- `search/`：请求校验、来源去重、父段重建、表格/键值提取、精确比较与完整统计。
- `index/`：Elasticsearch scroll 扫描、范围过滤和游标清理。
- `httpapi/`：受保护路由、知识库权限、文档范围、Excel 关联编排。
- `related/`：从 XLSX / XLS 原文件读取所有非空 Sheet。
- `web/`：两个查询页面、菜单/路由接入和中英文文案。
- `test/`：全部自定义 Go / 前端测试、测试数据和测试配置。
- `apidoc/`：Swagger UI、OpenAPI 契约和本地静态资源，入口 `/api/v1/docs/`。
- `scripts/`：前端依赖链接、统一测试入口与本机 WSL 服务管理。
- `checkyaml/`：提交钩子的 Go YAML 检查器，支持包含多个资源的 Kubernetes 清单。
- `fixtures/zd.zip`：迁移保留的原查询样本。
- `docs/api.md`：请求、完整返回示例与边界说明。
- `platform/`、`identity/`：平台 Key 管理、普通账号资源配置及业务 Key 工作空间校验。
- `web/platform-key/`：Admin 平台 Key 页面；调用和部署说明见 `docs/platform-api-key.md`。

查询功能接入现有 API 路由、前端路由和构建配置。平台 Key 另接入 Go Admin、数据库迁移和业务 Key 身份解析，新增 `custom_platform_key` 表。新增业务实现、文案和测试均在本目录，不新增 Go/npm 依赖。

## 使用

知识库侧栏增加“关键字检索”和“结构化查询”。两页均支持每行一个关键词，最多 20 个。关键词检索支持“任一匹配”和“全部匹配（同一文件）”，每个关键词按完整字面文本计数；结构化查询一次返回命中任一字段关键词的字段值，同一记录不重复、不跨记录拼接。两个接口均支持限制文档、完整扫描后分页。

查询结果支持切换为“JSON 数据”，按两空格缩进展示当前响应的 `data` 并可复制。结构化查询的 JSON 包含本次返回的全部关联 Excel Sheet 数据。API 在线文档见 `http://localhost:9222/api/v1/docs/`；详细说明见 `apidoc/README.md`。

结构化查询自动关联同一知识库中的同编号 Excel，例如：

```text
50000309266600000100_初始登记.pdf
50000309266600000100_应收账款清单.xlsx
50000309266600000100_附件.xls
```

返回原文件的全部非空 Sheet；只有表头、没有数据的 Sheet 和文件省略。关联数据在页面内分页显示，接口返回完整的工作簿数据。读取失败单独列入 `related_excel_errors`，不改动结构化记录总数。

## WSL 本机启动

本机已准备 Go 服务二进制、原生库、OCR 模型、词典及前端依赖。复用现有 MySQL、Redis、MinIO、Elasticsearch，增加 Go 所需 NATS；不需要重新安装，也不使用 Docker。

```bash
cd ~/bhyh/ragflow
bash custom/scripts/local-services.sh start
bash custom/scripts/local-services.sh status

# 需要时执行；仅管理 ragflow-local-* 服务。
bash custom/scripts/local-services.sh stop
bash custom/scripts/local-services.sh restart
```

业务页面：http://127.0.0.1:9222；管理页面：http://127.0.0.1:9222/admin。API 端口 9380，Admin 端口 9381，前端已经代理到 Go 服务。后台包含 ingestor 与 syncer。

- 业务账号为 `admin@ragflow.io`，沿用原密码、9 个知识库、34 份文档和原 API Key。
- 独立管理账号为 `system-admin@ragflow.io`，密码保存在本机 `custom/runtime/admin-credentials.json`，该文件不纳入版本控制。
- Go 配置：`custom/runtime/service_conf.yaml`；环境：`custom/runtime/go.env`；日志：`.local-dev/logs/`。
- 启动脚本只使用现有二进制与私有配置，不下载依赖、不执行数据库迁移、不初始化或修改账号。
- 这些是 WSL 用户级 systemd 服务。关闭终端后继续运行；WSL 重启后重新执行 start。

数据库在升级前已备份，路径记录于 `.local-dev/last-go-start-backup`。现有业务账号已通过官方管理 API 转为普通用户，独立管理员已验证登录。

修改 Go 代码后，使用本机准备好的环境重新编译：

```bash
set -a
source custom/runtime/go.env
set +a
export CC=clang CXX=clang++
bash build.sh --go
bash custom/scripts/local-services.sh restart
```

本机复用缓存的 Go 1.27，使用 LLD 20 链接。查询支持 Elasticsearch；Excel 关联从 MinIO 读取原文件。前端复用 `web/node_modules`，必要时执行 `bash custom/scripts/setup-web.sh` 恢复链接。

## GoLand 本机运行

本机运行配置保存在 `custom/.run/RAGFlow_API_WSL.local.run.xml`，GoLand 中名称为 **RAGFlow API WSL**。配置内使用 12 个独立的原生环境变量，包含 CGO 头文件、静态库、LLD 20 与模型路径；不使用 EnvFile，不提权运行。该配置包含本机路径，因此不纳入版本控制。

Go SDK 选择 WSL 中已有的 Go 1.27：
`/home/yanilo/go/pkg/mod/golang.org/toolchain@v0.0.1-go1.27.0.linux-amd64`。

WSL 重启后，先在终端启动已有配套服务，并将 API 交给 GoLand：

```bash
cd ~/bhyh/ragflow
bash custom/scripts/local-services.sh start
systemctl --user stop ragflow-local-api
```

然后在 GoLand 选择 **RAGFlow API WSL** 并点击 Run。停止 GoLand 中的 API 后，可以用 `bash custom/scripts/local-services.sh start` 恢复后台 API。

环境变量在 GoLand 的 Environment 对话框中必须是分别列出的名称和值；不要把所有变量拼接后放入 PATH 的值单元格。

## 验证

```bash
# 本目录回归，通过官方 build.sh 配置原生依赖。
bash custom/scripts/check.sh

# 同时检查前端输入和 Excel 展示交互场景。
bash custom/scripts/check.sh --web

# 前端生产构建
cd web
npm run build
```

测试统一放在 `custom/test/`。Go 测试位于 `test/testdata/<原包路径>/`，前端测试位于 `test/web/`，测试数据位于 `test/fixtures/`。检查脚本生成临时 Go overlay，并调用 `bash build.sh --test -overlay=... ./custom/...`，使 Go 测试仍在所属包中运行，可以验证私有函数。Go 默认跳过 `testdata/`，因此自定义测试须使用上述检查脚本；不带 overlay 的直接测试命令不会包含这些用例。权限测试使用内存 SQLite，ES 测试使用 httptest；默认单元测试不连接外部服务。

完整 Go 构建、各模式启动、官方统一测试入口和本机健康检查已通过。使用原 API Key 经前端代理验证了真实关键词与结构化查询；详细验证范围及 Excel 关联联调限制见 `docs/validation.md`。
