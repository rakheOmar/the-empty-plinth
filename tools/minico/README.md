# Official Minico M2.1 Q4_K_M local runtime — verified

The exact model requested by The Empty Plinth is installed locally:
- [Official model repository](https://huggingface.co/Mincofficial/Minico-M2.1-1.7B-GGUF), commit `6be0a2d192e956ad2137a7c339e837c1c6c14c57`.
- `Minico-M2.1-1.7B-Q4_K_M.gguf`: 1,099,628,736 bytes (1.10 GB decimal), SHA-256 `0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db`. The Hugging Face blob API metadata, author's SHA256SUMS, and calculated local SHA256 all agree.
- Official [llama.cpp b13368 CPU archive](https://github.com/ggml-org/llama.cpp/releases/tag/b13368), linked by [stable release v1.2.0](https://github.com/ggml-org/llama.cpp/releases/tag/v1.2.0); 24,501,903 bytes and matching GitHub release asset digest `20bc773e5520fd593df1cd7f51d9845f4b7e565296fbda940db739727358ba83`. Actual `llama-server` binary SHA-256 `83e9fb9dc312deff07f9fc13b8d1d1bba6c0f4831e0120f48ce020832ab2b006`; version 1.2.0-dev (build 13368, commit 7b923e60a). It runs on Debian 13 x86_64 using CPU only.
- LFM Open License v1.0 (included). The official model card states commercial-use limitations for companies with $10M+ annual revenue and required notices for redistribution. This private local development experiment did not redistribute the model. The 1.10 GB GGUF and runtime archive are **not** embedded in this small checkpoint; both can be restored from pinned official URLs.

## Restore and run

The verified scripts are included in `tools/minico`. From the project root on Linux x86_64 with curl, tar and sha256sum, run:

```bash
TOOLCHAIN_ROOT="$(cd .. && pwd)/toolchain"
bash tools/minico/setup-minico.sh "$TOOLCHAIN_ROOT"
TOOLCHAIN_ROOT="$TOOLCHAIN_ROOT" bash tools/minico/run-minico.sh
```

The first script downloads pinned official files and checks bytes and SHA-256 before installation; if already installed it verifies them. The second starts the foreground local server equivalent to:

```bash
llama-server -m Minico-M2.1-1.7B-Q4_K_M.gguf --host 127.0.0.1 --port 8080 \
  -ngl 0 -t 4 -tb 4 -c 8192 -np 1 --cache-ram 512 --jinja --no-reasoning-preserve --no-webui
```

Modify MINICO_THREADS, MINICO_BATCH_THREADS, MINICO_CONTEXT or MINICO_PORT only as needed. The 8K context is a measured game-smoke configuration, not a universal recommendation for long unconstrained reasoning or every possible game history. The author's chat-mode recommendation is larger. No remote endpoint is exposed. The native server has no API key and allows CORS; this is strictly a local development test, not production hosting. Stop it when done. If running Vite beside it in an isolated command environment, launch both in the same command namespace. The web app already proxies `/minico` to localhost port 8080 and uses native /completion, not /v1/chat/completions.

## Observed measurements

2026-12-30 02:44:53–02:45:55 IST on shared cloud VM (9 reported AMD EPYC 9V74 vCPU, 9.7 GiB RAM; 4 generation/batch threads, 8,192 context, one slot, zero GPU layers).

| Actual request | Outcome | Wall time | Decode |
|---|---|---:|---:|
| GET /health | HTTP 200, status ok | 3.53s to ready | — |
| POST /completion, constrained JSON | HTTP 200, exactly requested status/value | 7.07s | 2.68 tok/s |
| Arthur greeting | Valid actual model reply, Blood WASM commit #1 | 18.38s | 3.11 tok/s |
| Arthur starter question | Valid hold-line reply, Blood WASM commit #2 | 15.71s | 5.38 tok/s |
| Arthur reconstruction, legal door exhibit | Valid 9-cell board, Blood WASM commit #3 | 16.25s | 12.56 tok/s |

Peak server RSS 2,059,136 KiB (approximately 1.96 GiB); native test RSS peak 1,964,048 KiB. All three actual game turns completed within the app's 60-second deadline; no retry or fabricated model response. The test runs real existing app policy, completion transport and Blood WebAssembly through Bun; local file loading substitutes for Vite's WASM asset fetch only. No story rules were changed. The model's speed varied under shared VM load and a single trace does not establish stable throughput or full-case quality. Browser interaction, network failure behavior, larger histories and detailed narrative quality are separate tests.

## Reproduce the smoke

From the project root, after install:

```bash
set -e
base="$PWD/tools/minico"
export TOOLCHAIN_ROOT="$(cd .. && pwd)/toolchain"
mkdir -p "$base/results"
"$base/run-minico.sh" > "$base/results/server.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true' EXIT
python3 "$base/native-smoke.py" "$base/results/native.json"
bun --tsconfig-override tsconfig.app.json "$base/game-smoke.ts" "$base/results/game.json"
grep -E '^(VmRSS|VmHWM|VmSize|Threads):' "/proc/$pid/status"
```

If Bun is locally installed under `toolchain/bun/node_modules/.bin/bun`, use that executable instead of global bun. The original captured game JSON labels prompt string length as `promptBytes`; it is actually JS character/code-unit length, not UTF-8 bytes. New harness calls that field `promptCharacters`. Native metrics/logs are preserved verbatim. The old setup log indicated generic CORS warning; the tested listener is loopback-only and server was stopped cleanly.
