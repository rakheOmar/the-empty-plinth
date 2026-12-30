#!/usr/bin/env bash
set -euo pipefail
ROOT=/workspace/scratch/26ebbbd6b481
OUT="$ROOT/health-lifecycle-candidate"
BASE=880fffd90f74260f5a751ecfee844f760c1ca6c5
BUN="$ROOT/toolchain/bun/node_modules/.bin/bun"
for arm in control candidate; do
  mkdir -p "$OUT/$arm"
  git -C "$ROOT/the-empty-plinth" archive "$BASE" | tar -xf - -C "$OUT/$arm"
  ln -sfn "$ROOT/the-empty-plinth/node_modules" "$OUT/$arm/node_modules"
done
git -C "$OUT/candidate" apply --check "$OUT/model-health-lifecycle.patch"
git -C "$OUT/candidate" apply "$OUT/model-health-lifecycle.patch"
(cd "$OUT/candidate"; "$BUN" run typecheck; "$BUN" x --no-install vitest run --maxWorkers=1 src/test/model-health-monitor.test.ts src/test/game-machine.test.ts src/test/game-operations.test.ts src/test/minico-client.test.ts) >"$OUT/scoped.log" 2>&1
for arm in control candidate; do
  (cd "$OUT/$arm"; "$BUN" run build) >"$OUT/$arm-build.log" 2>&1
done
(cd "$OUT/control"; exec "$BUN" run preview --host 127.0.0.1 --port 5347) >"$OUT/control-preview.log" 2>&1 &
a=$!
(cd "$OUT/candidate"; exec "$BUN" run preview --host 127.0.0.1 --port 5348) >"$OUT/candidate-preview.log" 2>&1 &
b=$!
trap 'kill "$a" "$b" 2>/dev/null || true; pkill -P "$a" || true; pkill -P "$b" || true' EXIT
for i in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:5347/ >/dev/null 2>&1 && curl -fsS http://127.0.0.1:5348/ >/dev/null 2>&1; then break; fi
  sleep 1
done
timeout 90 node "$OUT/paired.cjs"
