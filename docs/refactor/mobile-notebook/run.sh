#!/usr/bin/env bash
set -u
cd /workspace/scratch/26ebbbd6b481
export PATH="/workspace/scratch/26ebbbd6b481/toolchain/bun/node_modules/.bin:$PATH"
(cd mobile-notebook-control && exec bun run dev --port 5317) >mobile-notebook-live/control-vite.log 2>&1 &
a=$!
(cd the-empty-plinth && exec bun run dev --port 5318) >mobile-notebook-live/candidate-vite.log 2>&1 &
b=$!
trap 'kill "$a" "$b" 2>/dev/null || true; pkill -P "$a" || true; pkill -P "$b" || true' EXIT
for i in $(seq 1 30); do curl -fsS http://127.0.0.1:5317/ >/dev/null 2>&1 && curl -fsS http://127.0.0.1:5318/ >/dev/null 2>&1 && break; sleep 1; done
timeout 150 node mobile-notebook-live/paired.cjs
