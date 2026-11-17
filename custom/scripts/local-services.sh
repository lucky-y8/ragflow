#!/usr/bin/env bash
# Start the prepared WSL environment. This script does not install dependencies.
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
runtime_dir="$project_dir/custom/runtime"
local_dir="$project_dir/.local-dev"
log_dir="$local_dir/logs"
units=(mysql redis minio elasticsearch nats admin api ingestor syncer web)

start_unit() {
  local name="$1" work_dir="$2" env_file="$3"
  shift 3
  local unit="ragflow-local-$name"
  if systemctl --user is-active --quiet "$unit"; then
    printf '%s is running\n' "$unit"
    return
  fi
  systemctl --user reset-failed "$unit" 2>/dev/null || true
  systemd-run --user --collect --unit="$unit" \
    --property="WorkingDirectory=$work_dir" \
    --property="EnvironmentFile=$env_file" \
    --property=UMask=0077 --property=TimeoutStopSec=45 \
    --property=Restart=on-failure --property=RestartSec=3 \
    --property="StandardOutput=append:$log_dir/$name.log" \
    --property="StandardError=append:$log_dir/$name.log" "$@"
}

wait_http() {
  local url="$1"
  for ((attempt = 0; attempt < 60; attempt++)); do
    if curl --fail --silent --max-time 2 --output /dev/null "$url"; then
      return
    fi
    sleep 1
  done
  printf 'Health check failed: %s; inspect %s\n' "$url" "$log_dir" >&2
  return 1
}

status() {
  for name in "${units[@]}"; do
    printf '%-32s %s\n' "ragflow-local-$name" "$(systemctl --user is-active "ragflow-local-$name" 2>/dev/null || true)"
  done
  printf '\nAPI: '
  curl --silent --show-error --max-time 5 http://127.0.0.1:9380/api/v1/system/healthz || true
  printf '\nWeb: http://127.0.0.1:9222\nAdmin: http://127.0.0.1:9222/admin\n'
}

start() {
  for required in "$runtime_dir/service_conf.yaml" "$runtime_dir/go.env" "$runtime_dir/nats.conf" "$local_dir/config/runtime.env" "$project_dir/bin/ragflow_server"; do
    if [[ ! -f "$required" ]]; then
      printf 'Missing prepared local file: %s\n' "$required" >&2
      return 1
    fi
  done
  mkdir -p "$log_dir"
  local env_file="$local_dir/config/runtime.env"
  start_unit mysql "$project_dir" "$env_file" \
    "$local_dir/tools/mysql-8.0.40-linux-glibc2.17-x86_64-minimal/bin/mysqld" "--defaults-file=$local_dir/config/mysql.cnf"
  start_unit redis "$project_dir" "$env_file" /usr/bin/redis-server "$local_dir/config/redis.conf"
  start_unit minio "$project_dir" "$env_file" \
    "$HOME/.local/bin/minio" server "$local_dir/data/minio" --address 127.0.0.1:19000 --console-address 127.0.0.1:19001
  start_unit elasticsearch "$project_dir" "$env_file" "$local_dir/tools/elasticsearch-8.11.3/bin/elasticsearch"
  start_unit nats "$project_dir" "$runtime_dir/go.env" /usr/sbin/nats-server -c "$runtime_dir/nats.conf"
  wait_http http://127.0.0.1:19200/_cluster/health
  wait_http http://127.0.0.1:19000/minio/health/live
  wait_http http://127.0.0.1:18222/healthz

  local binary="$project_dir/bin/ragflow_server"
  local config="$runtime_dir/service_conf.yaml"
  start_unit admin "$project_dir" "$runtime_dir/go.env" "$binary" --admin --config "$config" --name local-admin --log-level info
  wait_http http://127.0.0.1:9381/healthz
  start_unit api "$project_dir" "$runtime_dir/go.env" "$binary" --api --config "$config" --name local-api --log-level info \
    --admin-host 127.0.0.1:9381 --deepdoc-inference-cpu-cores 2 --deepdoc-inference-concurrency 1
  start_unit ingestor "$project_dir" "$runtime_dir/go.env" "$binary" --ingestor --config "$config" --name local-ingestor --log-level info \
    --admin-host 127.0.0.1:9381 --deepdoc-inference-cpu-cores 2 --deepdoc-inference-concurrency 1
  start_unit syncer "$project_dir" "$runtime_dir/go.env" "$binary" --syncer --config "$config" --name local-syncer --log-level info \
    --admin-host 127.0.0.1:9381
  wait_http http://127.0.0.1:9380/api/v1/system/healthz

  local node_bin
  node_bin="$(find "$HOME/.nvm/versions/node" -maxdepth 3 -type f -name node | sort -V | tail -n 1)"
  if [[ ! -x "$node_bin" ]]; then
    printf 'Existing Node executable was not found under ~/.nvm/versions/node\n' >&2
    return 1
  fi
  start_unit web "$project_dir/web" "$env_file" "$node_bin" "$project_dir/web/node_modules/vite/bin/vite.js" --host 127.0.0.1 --port 9222 --strictPort
  wait_http http://127.0.0.1:9222/api/v1/language
  status
}

stop() {
  local name
  for name in web syncer ingestor api admin nats elasticsearch minio redis mysql; do
    systemctl --user stop "ragflow-local-$name" 2>/dev/null || true
  done
}

case "${1:-status}" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  *) printf 'Usage: bash custom/scripts/local-services.sh [start|stop|restart|status]\n' >&2; exit 2 ;;
esac
