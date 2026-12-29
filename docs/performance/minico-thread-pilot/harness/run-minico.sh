#!/usr/bin/env bash
set -euo pipefail
toolchain="${TOOLCHAIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
server="$toolchain/llama-cpp/b13368/llama-b13368/llama-server"
model="$toolchain/models/Minico-M2.1-1.7B-Q4_K_M.gguf"
test -x "$server"
test -f "$model"
export LD_LIBRARY_PATH="$(dirname "$server")${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
# Private local-only listener; Vite proxies /minico/health and /minico/completion.
extra=()
if [ -n "${MINICO_CONTEXT_CHECKPOINTS:-}" ]; then extra+=(--ctx-checkpoints "$MINICO_CONTEXT_CHECKPOINTS"); fi
if [ -n "${MINICO_CHECKPOINT_MIN_STEP:-}" ]; then extra+=(--checkpoint-min-step "$MINICO_CHECKPOINT_MIN_STEP"); fi
exec "$server" -m "$model" --host 127.0.0.1 --port "${MINICO_PORT:-8080}" \
  -ngl 0 -t "${MINICO_THREADS:-4}" -tb "${MINICO_BATCH_THREADS:-${MINICO_THREADS:-4}}" \
  -c "${MINICO_CONTEXT:-8192}" -np 1 --cache-ram 512 --jinja --no-reasoning-preserve --no-webui "${extra[@]}"
