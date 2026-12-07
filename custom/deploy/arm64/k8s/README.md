# RAGFlow v1.0.0-dev：ARM64 镜像与 Kubernetes 部署

本套清单在灵雀云（Alauda Container Platform）的 `maas-rag` 命名空间 运行 RAGFlow、MySQL、Redis、Elasticsearch 和 NATS JetStream。文件和解析产物继续使用外部 OSS。`v0.24` 的 Server、Executor 使用 `STORAGE_IMPL=OSS`，此版本在 Go 配置中同时设置 `general.storage_engine: oss`。

### 离线镜像

五个离线包及各自的 `.tar.sha256` 与本手册同放在 `custom/deploy/arm64/k8s/`，全部为 `linux/arm64`。下列名称同时用于包文件和内网仓库标签。

| 服务 | 上游版本 | 用途 |
|---|---|---|
| MySQL | mysql:8.0.40 | 业务数据库，初始化 rag_flow 并授权给 ragflow 用户 |
| Redis | redis:7.4.12-bookworm | 缓存，使用 DB 1 和 AOF |
| Elasticsearch | elasticsearch:8.11.3 | 单节点，开启账号认证 |
| NATS | nats:2.14.2 | JetStream 文件持久化队列 |
| RAGFlow | 项目 v1.0.0-dev | 一个 Pod 内运行五个应用角色 |

将五个 tar 和对应校验文件放在能访问内网仓库的机器上，在文件所在目录运行。镜像包已包含清单引用的标签。

```bash
set -e
registry=10.224.32.103:32443/maas
for image in ragflow:v1.0.0-dev-arm64 mysql:8.0.40-arm64 redis:7.4.12-bookworm-arm64 elasticsearch:8.11.3-arm64 nats:2.14.2-arm64; do
  archive="${image/:/-}.tar"
  sha256sum -c "$archive.sha256"
  docker load -i "$archive"
  docker image inspect --format '{{.Os}}/{{.Architecture}}' "$registry/$image"
  docker push "$registry/$image"
done


# 导入镜像，会更新本机同名标签
docker load -i ragflow-v1.0.0-dev-arm64-20261203-b2cd1efb5.tar

# 登录内网镜像仓库，按提示输入用户名和密码
docker login 10.224.32.103:32443

# 推送带日期和提交号的版本标签
docker push 10.224.32.103:32443/maas/ragflow:v1.0.0-dev-arm64-20261203-b2cd1efb5

# 更新仓库中的固定标签，供现有 K8s 清单使用
docker push 10.224.32.103:32443/maas/ragflow:v1.0.0-dev-arm64
```

## 在灵雀云控制台部署

部署清单、脚本、镜像和手册都在本目录。先将五个 ARM64 镜像推送到集群可拉取的镜像仓库，按第 2 节核对本目录的 `config.yaml` 并填写外部 OSS 参数。打开灵雀云应用列表，选择“通过 YAML 创建”（Create from YAML），选中目标集群，确认命名空间是 `maas-rag`。使用部署目录 `custom/deploy/arm64/k8s/` 中的文件依次提交。[灵雀云操作说明](https://docs.alauda.cn/container_platform/4.4/developer/building_application/create_applications/yaml_app.html)

| 顺序 | 提交文件 | 何时继续 |
|---|---|---|
| 1 | `config.yaml` | 确认已填写 OSS 连接信息，ConfigMap 创建成功 |
| 2 | `middleware.yaml` 和 `nats.yaml` | 四个 StatefulSet 均 Ready，数据卷均为 Bound |
| 3 | `migrate.yaml` | 迁移 Job 显示 Complete |
| 4 | `apps.yaml` | `ragflow-v100` 的五个容器均 Ready，再打开 Service 的网页端口 |

## 文件与变化

| 文件 | 用途 |
| --- | --- |
| `build-image.sh` | 生成 Dockerfile；指定 `--push` 后构建并推送 ARM64 镜像 |
| `prepare-build.mjs` | 基于仓库当前 Dockerfile 补入 custom 后端、前端与启动校验 |
| `prepare-k8s.mjs`、`config.yaml.in` → `config.yaml` | 生成共享 ConfigMap，保留本地部署凭据 |
| `middleware.yaml` | MySQL、Redis 和 Elasticsearch 的 StatefulSet、内部 Service、PVC 和 NetworkPolicy |
| `apps.yaml` | API、Nginx、Admin、Ingestor、Syncer、Service；环境变量直接填写 |
| `migrate.yaml` | 单独执行数据库迁移的 Job |
| `nats.yaml` | 没有现成 NATS 时使用的单节点 JetStream、PVC 和 NetworkPolicy |
| `../../../test/deploy/arm64.test.mjs` | 构建接入点、配置引用、命令参数和 Service 端口检查 |

### 应用布局

`ragflow-v100` 是唯一的应用 Deployment，默认 1 个副本。每个 Pod 用同一个 RAGFlow 镜像启动五个容器：`nginx` 提供前端并代理接口，`api` 处理业务请求，`admin` 提供管理服务，`ingestor` 消费解析任务，`syncer` 同步数据源。进程间通过回环地址通信。Kubernetes 独立重启退出的容器，按角色采集日志。迁移 Job 在启动应用前执行一次。

应用保留原有每个角色的资源配置，单 Pod 合计请求 5550m CPU 和 19520Mi 内存，调度时需有一台 ARM64 节点能同时满足。Ingestor 请求 4 CPU、16Gi，解析任务并发为 2。当前更新策略为 Recreate，更新时有短暂停机。增加应用副本会同时增加五个角色，管理心跳按 Pod 内的 Admin 汇报。

MySQL、Redis、Elasticsearch 和 NATS 各使用一个独立的 StatefulSet 和 PVC。RAGFlow 通过集群内的服务名访问它们，通过配置的外部 Endpoint 访问 OSS。

## 1. ARM64 镜像怎么构建

这个项目有 CGO、C++ 和原生静态库，不能只把普通 Go 构建命令加上 `GOARCH=arm64`。这里让 BuildKit 在 ARM64 节点内运行原有 `build.sh --cpp` 和 `build.sh --go`，链接 ARM64 的 office_oxide、pdfium、pdf_oxide、ONNX Runtime，再打包前端与模型资源。

构建使用以下基础镜像：

- `infiniflow/github_action_runner:latest-arm64`：Go 1.27 工具链、CMake 4+、LLD 20+、ARM 原生库。
- `node:22.23.2-bookworm-slim`：在构建机的原生架构上编译前端静态文件，避免为静态资源执行 ARM 模拟编译；可通过 `WEB_RUNNER` 指定镜像或 digest。
- `infiniflow/ragflow_deps:latest`：DeepDoc `.ort`、OCR、BPE、embedding tokenizer 和字体。这是资源文件镜像，无需执行其中的程序；默认读取其 `linux/amd64` manifest。若你的资源镜像只发布了 ARM manifest，设置 `DEPS_PLATFORM=linux/arm64`。
- `ubuntu:24.04`：最终运行镜像。Go 二进制、Nginx、前端静态文件和模型资源都在这个镜像内。

本次构建使用的基础镜像 digest 已记录在 `build-info.json`。内网构建可以把 runner 和资源镜像同步到你的仓库，用 `RUNNER_ARM64`、`DEPS_IMAGE` 指定；正式构建建议固定 digest。仅镜像同步还不够，构建还要访问 APT、Nginx 软件源、Go/npm 仓库及 InfiniFlow/resource。`NEED_MIRROR=1` 只切换上游已实现的部分镜像源，不等于离线构建。

构建脚本会补入 `custom/httpapi`、`index`、`search`、`related`、`apidoc`、`platform`、`identity` 与 `custom/web`，因此镜像包含关键词检索、结构化查询、Excel 关联、Swagger、平台 API Key 和跨用户知识库管理。它会检测 LLD/CMake 版本，并在构建层及最终运行层执行各 Go 模式的 `--help`，拦截“链接成功但启动崩溃”的镜像。Go 的 help 当前返回码为 1，检查同时要求输出包含帮助参数。

### 使用 Kubernetes 内的 ARM64 构建节点

以下是待执行命令，不是已经执行的操作。在能访问集群的终端中操作，使用已有 Node.js 20+、Docker Buildx 和 kubectl。

```bash
cd /home/yanilo/bhyh/ragflow
kubectl config current-context
kubectl get nodes -L kubernetes.io/arch
kubectl get namespace maas-rag
docker buildx ls
```

已有 ARM64 builder 就复用它。没有时，可用 Kubernetes driver 创建；该命令会在集群内创建 BuildKit 工作负载，需要相应 RBAC 和集群准入许可。构建节点必须确实有 ARM64 CPU，资源不足时调整请求值。

```bash
docker buildx create --name ragflow-arm64 \
  --driver kubernetes --platform linux/arm64 \
  --driver-opt namespace=maas-rag,nodeselector=kubernetes.io/arch=arm64,requests.cpu=4,requests.memory=16Gi,limits.cpu=8,limits.memory=32Gi \
  --use
docker buildx inspect ragflow-arm64 --bootstrap
docker login 10.224.32.103:32443

# 只生成 custom/deploy/arm64/k8s/.build/Dockerfile 和专用 .dockerignore。
bash custom/deploy/arm64/k8s/build-image.sh --prepare-only

# 在 ARM 节点构建，并推送到已确认的仓库。
BUILDER=ragflow-arm64 \
  IMAGE=10.224.32.103:32443/maas/ragflow:v1.0.0-dev-arm64 \
  bash custom/deploy/arm64/k8s/build-image.sh --push

docker buildx imagetools inspect \
  10.224.32.103:32443/maas/ragflow:v1.0.0-dev-arm64

```

也可以在已有 ARM64 Linux 构建机上创建 `docker-container` 类型的 builder，再使用同一个脚本。当前 WSL 是 x86_64；没有 ARM 节点时，可使用 Docker Desktop 自带的 QEMU 模拟构建。先通过 `docker buildx ls` 确认 builder 的平台包含 `linux/arm64`，再指定相应名称，例如 `BUILDER=desktop-linux bash custom/deploy/arm64/k8s/build-image.sh --load`。模拟构建的编译速度通常比原生 ARM 慢，首次构建还需要下载镜像及项目依赖。`--load` 将镜像保存到本地 Docker，不推送仓库。

如果私有仓库使用自签 CA，BuildKit 和 Kubernetes 节点的容器运行时都需要信任该 CA；`docker login` 成功不代表另外两处已配置。Buildx 创建 builder 时可通过 `--buildkitd-config` 提供包含仓库 CA 的配置。这里没有默认关闭 TLS 验证。

专用 `.dockerignore` 使用源码白名单，排除 `.git`、本地运行配置、`custom/runtime`、依赖缓存及旧项目目录；保留仓库本身要求的 `conf/private.pem` / `public.pem` 协议资源。本目录的部署清单也不会进入镜像，连接信息通过 ConfigMap 挂载。临时构建文件位于本目录已忽略的 `.build/`，根 Dockerfile 不会修改。

正式发布建议改为唯一镜像 tag 或 digest，并同步修改 `apps.yaml` 中 5 个容器和 `migrate.yaml` 的镜像。基础镜像、Go 模块、模型与主程序必须配套，不能继续使用 v0.24 的依赖镜像。

## 2. 填写部署配置

从仓库根目录运行：

```bash
node custom/deploy/arm64/k8s/prepare-k8s.mjs
K8S=custom/deploy/arm64/k8s
```

直接在 `$K8S/config.yaml` 填写部署参数，使用同目录的五份 YAML 依次部署。首次生成配置时，MySQL root、MySQL 业务账号、Redis 和 Elasticsearch 各使用一组 16 位随机密码，每组均包含数字、大写字母、小写字母和符号。再次运行生成脚本会保留已有密码和 OSS 参数。如需转移已有实例，请携带实际的 `config.yaml`；PVC 中已有的账号沿用原密码。后续如修改密码，须同时更新服务端账号和客户端配置。

在生成的 `config.yaml` 的 `oss:` 下填写新 OSS 的 `endpoint_url`、`region`、`bucket`、`access_key`、`secret_key`。按实际对象路径设置 `prefix_path`，默认为空。签名和寻址默认采用当前 Go 驱动的 `v4` 和 `path`，按实际 OSS 接口核对。真实配置仅存放在本地交付目录。中间件和应用使用以下集群内地址：

| 服务 | 地址 | 默认 PVC |
|---|---|---|
| MySQL | ragflow-v100-mysql:3306 | 20Gi |
| Redis | ragflow-v100-redis:6379 | 5Gi |
| Elasticsearch | ragflow-v100-es:9200 | 40Gi |
| NATS | ragflow-v100-nats:4222 | 20Gi |

每个 PVC 使用集群默认 StorageClass，也可以在部署前为每个 `volumeClaimTemplates[].spec` 指定 `storageClassName`。同一命名空间升级已有 NATS 时，沿用其存储类、工作负载名和 PVC。跨命名空间迁移时，在新命名空间准备 PVC 并恢复持久化数据。`kvrocks: *redis_connection` 引用同一份 Redis 配置，供 v1.0.0 Go 配置解析器读取。

## 3. 启动中间件

先确认集群有 `maas-rag` 命名空间、可分配的 ARM64 节点和存储。运行 Elasticsearch 的节点需满足 `vm.max_map_count >= 262144`。这里的清单按单节点中间件编写。首次启动 MySQL、ES 和 Redis 会使用新卷，迁移旧数据时先恢复备份或导入快照，再启用应用。

```bash
set -e
if grep -qE 'REPLACE_|GENERATE_' "$K8S/config.yaml"; then
  echo '请先填写生成配置中的 OSS 参数' >&2
  exit 1
fi
kubectl apply -f "$K8S/config.yaml"
kubectl apply -f "$K8S/middleware.yaml" -f "$K8S/nats.yaml"
for service in mysql redis es nats; do
  kubectl -n maas-rag rollout status "statefulset/ragflow-v100-$service" --timeout=10m
done
kubectl -n maas-rag get pvc
```

## 4. 迁移并启动

**先在旧数据的副本上验收。** v0.24 / v0.27 到当前 Go 版本涉及数据库迁移、模型实例和解析流程变化，不能保证旧解析任务、切片和模型设置直接可用。验收环境需隔离 MySQL、Redis DB、ES 索引与 OSS 数据，不能让两套写入进程操作同一份生产数据。

若集群已部署此前拆分的 v1.0.0-dev 清单，先记录副本数，在维护窗口排空任务并将 `ragflow-v100-api`、`ragflow-v100-admin`、`ragflow-v100-ingestor`、`ragflow-v100-syncer` 四个旧 Deployment 缩至 0。在同一命名空间应用新清单会更新现有 Service 的 selector；同名迁移 Job 已成功且数据库版本相同时无需重复迁移。已有 NATS 的升级继续使用原 StatefulSet 名称、PVC 和存储类。

生产切换按以下顺序执行：

1. 备份 MySQL，创建 ES 快照并确认 OSS 恢复方式，记录旧资源和副本数。
2. 暂停外部上传/解析请求，等待旧任务结束，停止旧 API、executor 和其他写入进程。旧 Redis 队列不会自动转成 NATS 任务，未完成文档需在新版重新提交解析。
3. 等待中间件就绪，并确认 OSS 权限和已有数据的恢复结果，再执行迁移 Job。

```bash
# 以下缩容命令仅用于从旧版切换；全新部署直接从迁移 Job 开始。
kubectl -n "${OLD_NS:?请设置为旧服务实际所在的命名空间}" scale deployment/ragflow-server-v24 deployment/ragflow-executor-v24-01 --replicas=0

kubectl apply --dry-run=server -f "$K8S/migrate.yaml"
kubectl apply -f "$K8S/migrate.yaml"
kubectl -n maas-rag logs -f job/ragflow-v100-migrate
kubectl -n maas-rag wait --for=condition=complete job/ragflow-v100-migrate --timeout=1800s
```

迁移 Job 不自动重试。若失败，先检查日志与数据库状态，再决定重试；不要跳过失败直接启动。它与应用清单分开，避免每个 API 副本同时改表。再次发布需要重新运行迁移时，先保存 Job 日志，再删除已结束的同名 Job 或使用新的 Job 名。

```bash
# 上一步明确成功后再运行。
kubectl apply --dry-run=server -f "$K8S/apps.yaml"
kubectl apply -f "$K8S/apps.yaml"
kubectl -n maas-rag rollout status deployment/ragflow-v100 --timeout=600s
kubectl -n maas-rag get pods,svc
```

API/Admin 有 HTTP 启动、存活与就绪探针；Ingestor/Syncer 没有 HTTP 监听，Deployment Available 只说明进程在运行，还要在管理页检查心跳并实际解析一份文档。数据库与对象存储的业务可用性需通过验收确认，ping 探针不替代这些检查。

新 Service `ragflow-v100` 自动分配新的 NodePort，不占用旧端口。通过 `kubectl -n maas-rag get svc ragflow-v100` 查看，80 对应网页、9380 对应直接业务 API。管理接口走网页端口下的 `/api/v1/admin`，管理 Service 9381 只在集群内开放。

若旧 Service 也位于 `maas-rag`，要让旧网页 `32263` 和 API `32013` 端口保持不变，验收后可以把旧 `ragflow-server` Service 的 selector 改为 `app.kubernetes.io/name: ragflow-v100`，并把 targetPort 分别改成 `http` 和 `api`。旧管理 NodePort `32001` 的 targetPort 也需改成 `http`，通过 Nginx 转发 `/api/v1/admin`。先保存旧 Service 清单供回退，不要复制旧导出中的 clusterIP、managedFields、status 来重建对象。

若旧 Service 位于其他命名空间，通过灵雀云路由或负载均衡把流量切到 `maas-rag/ragflow-v100`。Service 的 selector 只能选择同一命名空间的 Pod。

升级后回退旧程序必须配套恢复迁移前的数据库/索引状态；仅把镜像改回旧 tag 不保证可用。

## 5. 验收与管理配置

```bash
# 本机查看前端、管理页和嵌入的 Swagger。
kubectl -n maas-rag port-forward svc/ragflow-v100 8080:80
```

浏览器打开：

- 网页：`http://127.0.0.1:8080/`
- 管理页：`http://127.0.0.1:8080/admin`
- Swagger：`http://127.0.0.1:8080/api/v1/docs/`
- OpenAPI：`http://127.0.0.1:8080/api/v1/openapi.json`

另一个终端可检查：

```bash
curl -fsS http://127.0.0.1:8080/api/v1/system/version
curl -fsS http://127.0.0.1:8080/api/v1/system/healthz
kubectl -n maas-rag logs deploy/ragflow-v100 -c api --tail=100
kubectl -n maas-rag logs deploy/ragflow-v100 -c ingestor --tail=100
```

保留已有业务账号和 API Key；管理账号单独使用。清单没有启用 `--init-superuser`，避免把原业务账号变成管理员。如果迁移后的数据库没有管理员，在 Admin 容器的 `env` 中直接填写独立管理邮箱与密码（`DEFAULT_SUPERUSER_EMAIL` / `DEFAULT_SUPERUSER_PASSWORD` 的 `value`），临时添加 `--init-superuser` 完成初始化，确认成功后移除该参数；不要用业务邮箱初始化。

管理端保存实际 embedding/MinerU 模型实例，然后检查知识库与解析流水线引用。出现 `instance "default" lookup failed` 时，需要纠正模型实例配置或调用参数，增加 Pod 副本不会解决。MinerU 服务需由集群访问；本镜像不自动部署 MinerU GPU 推理服务。ClickHouse/OTel 分析采集不在这份核心查询与解析部署范围内。

验收至少包括：原知识库列表、原 PDF 下载、MinerU 重解析、关键词检索、结构化查询、同编号 Excel 的非空 Sheet 返回、`initial_reg_cert_no`、`records.documents[].related_excel_files` 和 Swagger 文档。原来的 `/v1/user/login` 等 Python 路由不在新服务中，调用方继续使用已调整的 `/api/v1` 接口。

ConfigMap 使用 subPath 挂载，修改后要重启对应 Deployment 才会加载新内容。环境变量随 Deployment / Job 定义更新。应用清单默认关闭新用户自助注册；需要时修改 API 的 `ENABLE_REGISTER` 环境变量并应用清单。

## 本地检查与参考

```bash
# 使用已有前端依赖，不重新安装。
node --test custom/test/deploy/arm64.test.mjs
bash -n custom/deploy/arm64/k8s/build-image.sh
bash custom/deploy/arm64/k8s/build-image.sh --prepare-only
```

本地配置检查覆盖文件语法、当前源码中的启动参数、构建接入点与资源引用。镜像构建及启动检查已通过；完整数据库连接、解析任务、集群资源准入和旧数据可读性仍需进行部署验收。

- [Docker：Kubernetes Buildx driver](https://docs.docker.com/build/builders/drivers/kubernetes/)
- [Docker：多架构构建与原生节点](https://docs.docker.com/build/building/multi-platform/)
- [Kubernetes：启动、存活和就绪探针](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
- [NATS：JetStream](https://docs.nats.io/concepts/jetstream)
