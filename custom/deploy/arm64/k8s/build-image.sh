#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."

usage() {
  cat <<'EOF'
Usage: bash custom/deploy/arm64/k8s/build-image.sh [--prepare-only|--push|--load]
Default: --prepare-only (generate files without contacting Docker).
Environment:
  IMAGE            default 10.224.32.103:32443/maas/ragflow:v1.0.0-dev-arm64
  BUILDER          an existing ARM64-capable Buildx builder (required to build)
  RAGFLOW_VERSION  default v1.0.0-dev
  RUNNER_ARM64     optional prepared runner image/tag or digest
  DEPS_IMAGE       optional resource image/tag or digest
  DEPS_PLATFORM    default linux/amd64 (resource files only, no execution)
  WEB_RUNNER       optional Node image; frontend uses the builder's native platform
  NEED_MIRROR      default 0
  GOPROXY          optional Go module proxy
EOF
}

action="${1:---prepare-only}"
case "$action" in
  --help|-h) usage; exit 0 ;;
  --prepare-only|--push|--load) ;;
  *) usage >&2; exit 2 ;;
esac
[[ $# -le 1 ]] || { usage >&2; exit 2; }
command -v node >/dev/null || { echo 'Node.js 20+ is required (use the existing frontend toolchain).' >&2; exit 1; }
node custom/deploy/arm64/k8s/prepare-build.mjs
[[ "$action" != --prepare-only ]] || exit 0
: "${BUILDER:?Set BUILDER to an ARM64-capable Buildx builder}"
image="${IMAGE:-10.224.32.103:32443/maas/ragflow:v1.0.0-dev-arm64}"
args=(--builder "$BUILDER" --platform linux/arm64 --progress plain
  --file custom/deploy/arm64/k8s/.build/Dockerfile --tag "$image"
  --build-arg "RAGFLOW_VERSION=${RAGFLOW_VERSION:-v1.0.0-dev}"
  --build-arg "NEED_MIRROR=${NEED_MIRROR:-0}")
for name in RUNNER_ARM64 DEPS_IMAGE DEPS_PLATFORM WEB_RUNNER GOPROXY; do
  [[ -z "${!name:-}" ]] || args+=(--build-arg "$name=${!name}")
done
docker buildx inspect "$BUILDER"
docker buildx build "${args[@]}" "$action" .
