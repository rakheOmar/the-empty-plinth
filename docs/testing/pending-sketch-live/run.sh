#!/usr/bin/env bash
set -euo pipefail
root=/workspace/scratch/26ebbbd6b481
export PATH="$root/toolchain/bun/node_modules/.bin:$PATH"
export TOOLCHAIN_ROOT="$root/toolchain" PORT=4180 MINICO_PORT=8084
cd "$root/the-empty-plinth"
bash tools/deploy/run-local.sh > "$root/pending-sketch-live/server.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true' EXIT
for i in $(seq 1 100); do
  if ! kill -0 "$pid" 2>/dev/null; then cat "$root/pending-sketch-live/server.log" >&2; exit 1; fi
  if curl -fsS --connect-timeout 1 --max-time 2 http://127.0.0.1:4180/minico/health 2>/dev/null | grep -q '"status":"ok"'; then break; fi
  if [[ "$i" -eq 100 ]]; then echo 'Proxy not ready' >&2; exit 1; fi
  sleep 1
done
node "$root/pending-sketch-live/smoke.cjs"
