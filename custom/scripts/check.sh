#!/usr/bin/env bash
set -euo pipefail
task_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$task_root"
if [[ -f custom/runtime/go.env ]]; then
  set -a
  source custom/runtime/go.env
  set +a
fi
task_overlay="$(mktemp "${TMPDIR:-/tmp}/ragflow-custom-tests.XXXXXX.json")"
trap 'rm -f -- "$task_overlay"' EXIT
node custom/test/overlay.mjs > "$task_overlay"
bash build.sh --test -overlay="$task_overlay" ./custom/...
if [[ "${1:-}" == "--web" ]]; then
  bash custom/scripts/setup-web.sh
  web/node_modules/.bin/oxlint custom/web custom/test/web
  (cd web && node_modules/.bin/jest --config ../custom/test/jest.config.cjs --runInBand)
fi
