#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
QA="$ROOT/handoff-recovery-qa"
export PATH="$ROOT/toolchain/bun/node_modules/.bin:$PATH" TOOLCHAIN_ROOT="$ROOT/toolchain" PORT=4178 MINICO_PORT=8088
cd "$QA/recovered"
bash tools/deploy/run-local.sh >"$QA/launcher.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true' EXIT
for i in $(seq 1 90); do
  kill -0 "$pid"
  if curl -fsS --connect-timeout 1 --max-time 2 http://127.0.0.1:4178/minico/health >"$QA/health.json" 2>/dev/null && grep -q '"status":"ok"' "$QA/health.json"; then break; fi
  if [[ "$i" -eq 90 ]]; then exit 1; fi
  sleep 1
done
node "$QA/play.mjs" "$QA/documentary" 4178 >"$QA/documentary-console.log" 2>&1
node "$QA/native/smoke.cjs" >"$QA/native-console.log" 2>&1
