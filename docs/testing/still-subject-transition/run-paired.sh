#!/usr/bin/env bash
set -euo pipefail
qa="$(cd "$(dirname "$0")" && pwd)"
root="$(dirname "$qa")"
project="$root/the-empty-plinth"
base="5551388bf64dceee47da24c33102b0d8612292e2"
run="$qa/run-$(date -u '+%Y%m%dT%H%M%SZ')"
mkdir -p "$run"/{control,candidate,results}
for arm in control candidate; do
  git -C "$project" archive "$base" | tar -x -C "$run/$arm"
  ln -s "$project/node_modules" "$run/$arm/node_modules"
done
(cd "$run/candidate" && git apply "$qa/still-transition-quality.patch")
printf 'base=%s\npatch_sha256=%s\n' "$base" "$(sha256sum "$qa/still-transition-quality.patch" | cut -d' ' -f1)" > "$run/results/snapshot.txt"
export PATH="$root/toolchain/bun/node_modules/.bin:$PATH"
(cd "$run/candidate" && bun run typecheck && bun x --no-install vitest run --maxWorkers=2 src/test/stage-stills.test.ts src/test/stage-host.test.ts) > "$run/results/scoped.log" 2>&1
(cd "$run/control" && node node_modules/vite/bin/vite.js build) > "$run/results/control-build.log" 2>&1
(cd "$run/candidate" && node node_modules/vite/bin/vite.js build) > "$run/results/candidate-build.log" 2>&1
(cd "$run/control" && exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5357 --strictPort) > "$run/results/control-preview.log" 2>&1 &
p1=$!
(cd "$run/candidate" && exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5358 --strictPort) > "$run/results/candidate-preview.log" 2>&1 &
p2=$!
trap 'kill "$p1" "$p2" 2>/dev/null || true; wait "$p1" "$p2" 2>/dev/null || true' EXIT
for port in 5357 5358; do for n in $(seq 1 30); do curl -fsS "http://127.0.0.1:$port/" >/dev/null 2>&1 && break; sleep 1; done; curl -fsS "http://127.0.0.1:$port/" >/dev/null; done
node "$qa/paired.mjs" "$run/results" 5357 5358 | tee "$run/results/browser.log"
printf '%s\n' "$run"
