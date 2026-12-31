#!/usr/bin/env bash
set -euo pipefail
root="/workspace/scratch/26ebbbd6b481/the-empty-plinth"
cd "$root"
: "${TOOLCHAIN_ROOT:=$(cd .. && pwd)/toolchain}"
: "${MINICO_PORT:=8080}"
: "${PORT:=4173}"
export TOOLCHAIN_ROOT MINICO_PORT PORT
if [[ ! -f dist/index.html ]]; then
  echo 'Build the production app first: bun run build' >&2
  exit 1
fi
if curl -fsS --connect-timeout 1 --max-time 2 "http://127.0.0.1:$MINICO_PORT/health" >/dev/null 2>&1; then
  echo "An existing Minico server is running on port $MINICO_PORT; run bun tools/deploy/serve.mjs instead." >&2
  exit 1
fi
bash tools/minico/run-minico.sh &
model_pid=$!
printf "%s\n" "$model_pid" > /workspace/scratch/26ebbbd6b481/local-startup-qa/owned-model.pid
proxy_pid=""
cleanup() {
  if [[ -n "$proxy_pid" ]]; then kill "$proxy_pid" 2>/dev/null || true; wait "$proxy_pid" 2>/dev/null || true; fi
  kill "$model_pid" 2>/dev/null || true
  wait "$model_pid" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
bun tools/deploy/serve.mjs &
proxy_pid=$!
for ((i=1; i<=90; i++)); do
  if ! kill -0 "$proxy_pid" 2>/dev/null; then echo 'Local game server exited during startup.' >&2; exit 1; fi
  if ! kill -0 "$model_pid" 2>/dev/null; then echo 'Minico exited during startup.' >&2; exit 1; fi
  if curl -fsS --connect-timeout 1 --max-time 2 "http://127.0.0.1:$MINICO_PORT/health" 2>/dev/null | grep -q '"status":"ok"'; then break; fi
  if [[ "$i" -eq 90 ]]; then echo 'Minico did not become healthy.' >&2; exit 1; fi
  sleep 1
done
wait "$proxy_pid"
