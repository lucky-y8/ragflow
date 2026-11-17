#!/usr/bin/env bash
set -euo pipefail
task_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$task_root"
if [[ ! -d web/node_modules ]]; then
  echo 'Run npm ci in web/ first.' >&2
  exit 1
fi
if [[ ! -e custom/web/node_modules && ! -L custom/web/node_modules ]]; then
  ln -s ../../web/node_modules custom/web/node_modules
fi
if [[ "$(readlink -f custom/web/node_modules)" != "$(readlink -f web/node_modules)" ]]; then
  echo 'custom/web/node_modules must point to web/node_modules. Resolve the existing directory before continuing.' >&2
  exit 1
fi
