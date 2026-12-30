#!/usr/bin/env bash
set -eu
cd /workspace/scratch/26ebbbd6b481
export PATH="/workspace/scratch/26ebbbd6b481/toolchain/bun/node_modules/.bin:$PATH"
for arm in control candidate; do
  (cd "dirty-cull-$arm"; ./node_modules/.bin/vite build --config stage-qa.config.ts) >"dirty-cull-live/$arm-build.log" 2>&1
done
(cd dirty-cull-control && exec ./node_modules/.bin/vite preview --config stage-qa.config.ts --port 5321) >dirty-cull-live/control-preview.log 2>&1 &
a=$!
(cd dirty-cull-candidate && exec ./node_modules/.bin/vite preview --config stage-qa.config.ts --port 5322) >dirty-cull-live/candidate-preview.log 2>&1 &
b=$!
trap 'kill "$a" "$b" 2>/dev/null || true' EXIT
for i in $(seq 1 20); do curl -fsS http://127.0.0.1:5321/stage-qa.html >/dev/null 2>&1 && curl -fsS http://127.0.0.1:5322/stage-qa.html >/dev/null 2>&1 && break; sleep 1; done
timeout 115 node dirty-cull-live/paired.cjs "$PWD/dirty-cull-live" 5321 5322
