#!/usr/bin/env bash
set -eu
cd /workspace/scratch/26ebbbd6b481
(cd dirty-cull-control && exec ./node_modules/.bin/vite preview --config stage-qa.config.ts --port 5321) >dirty-cull-live/desktop/control-preview.log 2>&1 &
a=$!
(cd dirty-cull-candidate && exec ./node_modules/.bin/vite preview --config stage-qa.config.ts --port 5322) >dirty-cull-live/desktop/candidate-preview.log 2>&1 &
b=$!
trap 'kill "$a" "$b" 2>/dev/null || true' EXIT
for i in $(seq 1 10); do curl -fsS http://127.0.0.1:5321/stage-qa.html >/dev/null 2>&1 && curl -fsS http://127.0.0.1:5322/stage-qa.html >/dev/null 2>&1 && break; sleep 1; done
timeout 65 node dirty-cull-live/desktop/paired.cjs "$PWD/dirty-cull-live/desktop" 5321 5322
