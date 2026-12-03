# 自定义扩展约定

- 用户要求：后续新增的业务代码、前端组件、测试、脚本和扩展文档统一放在 `custom/` 下。
- 本项目后续 ARM64 镜像、部署清单、部署脚本和手册统一放在 `custom/deploy/arm64/k8s/`。该目录的 `config.yaml` 是本地实际部署配置，含凭据的文件及镜像包均不得提交。部署测试沿用 `custom/test/deploy/`。
- 测试文件统一放在 `custom/test/`：Go 测试按原包路径放在 `test/testdata/`，前端测试放在 `test/web/`，样本放在 `test/fixtures/`。使用 `bash custom/scripts/check.sh`（包含前端时加 `--web`）；脚本通过 Go overlay 在原包中执行测试，不要在业务目录新增测试文件。
- 优先复用现有接入点。确需接入主项目时，仅对已有路由、构建配置等文件做最小修改，不在其他目录新增实现文件。
- Swagger/OpenAPI 实现在 `apidoc/`；修改接口时同步更新其契约。`openapi.json` 由 `node custom/apidoc/spec.mjs` 生成。
- 查询页面和共享展示组件在 `web/`；遵循根目录与 `web/AGENTS.md` 的 Go、前端规范。
- `runtime/` 中的本机凭据、缓存与临时产物不得提交。
