import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

// Keep the repository Dockerfile as the build definition; fail if its integration
// points change instead of silently omitting the custom API or frontend.
export function renderDockerfile(source) {
  let result = source.replace(/\r\n/g, "\n");
  function replaceOnce(anchor, replacement) {
    if (result.split(anchor).length !== 2) {
      throw new Error(`Dockerfile integration point changed: ${anchor.slice(0, 90)}`);
    }
    result = result.replace(anchor, replacement);
  }
  replaceOnce(
    "ARG TARGETARCH\n",
    `ARG TARGETARCH
ARG RUNNER_AMD64=infiniflow/github_action_runner:latest
ARG RUNNER_ARM64=infiniflow/github_action_runner:latest-arm64
ARG DEPS_IMAGE=infiniflow/ragflow_deps:latest
ARG DEPS_PLATFORM=linux/amd64
ARG WEB_RUNNER=node:22.23.2-bookworm-slim
# This scratch image contains data, so its manifest architecture is immaterial.
FROM --platform=\${DEPS_PLATFORM} \${DEPS_IMAGE} AS resources
`,
  );
  replaceOnce(
    "FROM infiniflow/github_action_runner:latest      AS runner-amd64",
    "FROM ${RUNNER_AMD64} AS runner-amd64",
  );
  replaceOnce(
    "FROM infiniflow/github_action_runner:latest-arm64 AS runner-arm64",
    "FROM ${RUNNER_ARM64} AS runner-arm64",
  );
  const resourceMount = "from=infiniflow/ragflow_deps:latest,";
  if (result.split(resourceMount).length !== 5) throw new Error("Resource mounts changed");
  result = result.replaceAll(resourceMount, "from=resources,");
  replaceOnce(
    "FROM runner-${TARGETARCH} AS web-builder\nUSER root",
    "FROM --platform=$BUILDPLATFORM ${WEB_RUNNER} AS web-builder\nUSER root\nARG BUILDARCH",
  );
  result = result.replaceAll("id=ragflow_npm,", "id=ragflow_npm_${BUILDARCH},");
  replaceOnce(
    "COPY docs docs\n",
    `COPY docs docs
COPY custom/web custom/web
RUN ln -s ../../web/node_modules custom/web/node_modules
`,
  );
  const versionStart = result.indexOf("# Stamp the build version");
  const versionEnd = result.indexOf("# ── go-builder stage");
  if (versionStart < 0 || versionEnd <= versionStart) throw new Error("Version stage changed");
  result =
    result.slice(0, versionStart) +
    `ARG RAGFLOW_VERSION=v1.0.0-dev
RUN printf '%s\\n' "$RAGFLOW_VERSION" > /ragflow/VERSION

` +
    result.slice(versionEnd);
  replaceOnce(
    "COPY cmd cmd\n",
    `COPY cmd cmd
COPY custom/httpapi custom/httpapi
COPY custom/index custom/index
COPY custom/search custom/search
COPY custom/related custom/related
COPY custom/apidoc custom/apidoc
COPY custom/platform custom/platform
COPY custom/identity custom/identity
`,
  );
  replaceOnce(
    "ENV GOMODCACHE=/root/.cache/gomod GOCACHE=/root/.cache/gobuild",
    `ENV GOMODCACHE=/root/.cache/gomod GOCACHE=/root/.cache/gobuild
ARG TARGETARCH
# Ensure -fuse-ld=lld resolves to the linker that passed startup verification.
ENV PATH="/usr/lib/llvm-20/bin:$PATH"
RUN test "$(uname -m)" = aarch64 && test "$TARGETARCH" = arm64 && \\
    test "$(go env GOHOSTARCH)" = arm64 && \\
    ld.lld --version && \\
    test "$(ld.lld --version | awk '{for(i=1;i<=NF;i++) if($i=="LLD"){split($(i+1),v,"."); print v[1]; exit}}')" -ge 20 && \\
    test "$(cmake --version | head -1 | awk '{split($3,v,"."); print v[1]}')" -ge 4
`,
  );
  replaceOnce(
    "##### production stage",
    `# Help exits 1 in this server. Crashes, timeouts, and missing help are failures.
RUN for mode in api admin ingestor syncer migrate; do \\
      rc=0; timeout 30s ./bin/ragflow_server --$mode --help > /tmp/help.txt 2>&1 || rc=$?; \\
      cat /tmp/help.txt; \\
      test "$rc" -le 1 && grep -q -- '--config' /tmp/help.txt || exit 1; \\
    done

##### production stage`,
  );
  replaceOnce("ENV PYTHONPATH=/ragflow/\n", "");
  // Kubernetes mounts the ConfigMap configuration and invokes Go directly.
  replaceOnce("COPY docker/service_conf.yaml.template ./conf/service_conf.yaml.template\n", "");
  replaceOnce("COPY --chmod=755 docker/entrypoint*.sh ./\n", "");
  replaceOnce(
    'ENTRYPOINT ["./entrypoint.sh"]',
    `ENTRYPOINT ["/ragflow/bin/ragflow_server"]
CMD ["--api", "--config", "/ragflow/conf/service_conf.yaml"]`,
  );
  replaceOnce(
    "COPY --from=web-builder /ragflow/VERSION /ragflow/VERSION",
    `COPY --from=web-builder /ragflow/VERSION /ragflow/VERSION
# Verify the binary also loads against the final image's glibc/libstdc++.
RUN for mode in api admin ingestor syncer migrate; do \\
      rc=0; timeout 30s ./bin/ragflow_server --$mode --help > /tmp/help.txt 2>&1 || rc=$?; \\
      cat /tmp/help.txt; \\
      test "$rc" -le 1 && grep -q -- '--config' /tmp/help.txt || exit 1; \\
    done`,
  );
  return result;
}

export function renderDockerignore() {
  return `# Explicit source allowlist: never send workstation credentials or caches.
**
!Dockerfile
!build.sh
!go.mod
!go.sum
!cmd/**
!internal/**
!web/**
!docs/**
!conf/*.json
!conf/models/**
!conf/agentic_rag.yaml
!conf/public.pem
!conf/private.pem
!docker/nginx/**
!custom/httpapi/**
!custom/index/**
!custom/search/**
!custom/related/**
!custom/apidoc/**
!custom/platform/**
!custom/identity/**
!custom/web/**
**/node_modules
**/.git
**/.venv
**/__pycache__
**/cmake-build-*
**/testdata
**/*.log
web/dist
web/.vite-cache
web/.env*.local
custom/runtime
conf/*service_conf*
internal/rag/res/deepdoc
internal/binding/cpp/build
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = path.join(root, "custom/deploy/arm64/k8s/.build");
  mkdirSync(output, { recursive: true });
  writeFileSync(
    path.join(output, "Dockerfile"),
    renderDockerfile(readFileSync(path.join(root, "Dockerfile"), "utf8")),
  );
  writeFileSync(path.join(output, "Dockerfile.dockerignore"), renderDockerignore());
  console.log(`Generated ${output}/Dockerfile and its private-context exclusions`);
}
