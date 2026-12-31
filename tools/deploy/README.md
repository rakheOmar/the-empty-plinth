# Local production-like game server

This is a loopback-only launch option for the built game and the verified local Minico runtime. It is **not a public deployment** and does not create a tunnel or submit to the hackathon. Browser and model stay on the same local machine. The development Vite proxy remains unchanged.

## Run

From the project root, install the pinned local Minico runtime and model using [the verified setup](../minico/README.md), then:

```bash
bun install --frozen-lockfile
bun run build:local
TOOLCHAIN_ROOT="$(cd .. && pwd)/toolchain" bash tools/deploy/run-local.sh
```

Open `http://127.0.0.1:4173/?minico=server` to use the native server. The plain URL uses on-device WebGPU. The launcher starts the built documentary game and the existing local Minico server concurrently, with the same four-thread, one-slot model settings. You can open the game immediately; Minico initially reports offline while loading and becomes ready only after an actual healthy response. The launcher still exits and cleans up both owned processes if startup fails. Ctrl+C terminates only the launcher-owned processes. If you already started your own local Minico server (including Windows), use `bun tools/deploy/serve.mjs` instead. `PORT` and `MINICO_PORT` may select different local ports. `DIST_DIR` must contain a valid built production app.

## Static delivery

Built text, JavaScript, CSS, JSON, SVG and WASM can be served as precomputed Brotli or gzip variants when the browser accepts them. Identity fallback and HEAD preserve original MIME and representation length. Only eligible text files within bounded startup budget are compressed. The optional `build:local` step generates Brotli4 GLB sidecars on disk outside public routes. The server validates original and encoded hashes before enabling each sidecar; missing or stale variants fall back to identity. Three FileLoader receives the original decoded size in `X-File-Size`. Audio, fonts, WebP and Minico API responses are unchanged; ordinary `bun run build` still works without GLB sidecars. See [actual GLB A/B](../../docs/performance/glb-transfer/README.md). Restart after rebuilding dist. See [actual throttled browser comparison](../../docs/performance/local-production-compression/README.md).

## What this local server restricts

- Binds `127.0.0.1` only and validates loopback Host/same-origin browser requests. Serves only approved built artifact roots and index, not repository sources, Git history, model weights or an arbitrary file path. Built entry validation rejects an accidental source checkout. MIME is explicit for WASM, GLB, MP3, fonts and image/script assets.
- Fixed upstream only: `/minico/health` GET and `/minico/completion` POST, never a wildcard proxy, arbitrary host or redirect. JSON body cap 128 KiB, prompt byte cap 32 KiB, expected request-key and sampling validation, `n_predict` ≤350, one in-flight proxy completion at a time; native model remains configured for one slot. It does not log prompts. Health 2.8-second and completion 58-second upstream deadlines, with abort guards; native server cancellation latency was not independently measured.
- Supports local production smoke testing without exposing the unauthenticated model service. The health status is advisory; existing Blood documentary investigation remains available even when local Minico is unavailable.

A judge-accessible link remains a separate deployment decision. If publicly hosting this game later, adapt the verified server behind an approved TLS frontend and explicit public host/origin, access/rate/capacity controls, and a protected private model listener. This local version deliberately rejects non-loopback Host headers. Do not assume these local limits alone make an arbitrary public inference endpoint safe. No tunnel, hosting, public deployment or submission has been created.

## Local contract tests

```bash
bun test tools/deploy/serve.test.mjs
```

These run real loopback HTTP against a controlled stub, not Minico: static WASM/audio/GLB MIME, source-tree rejection, request/path/method/origin validation, health status, fixed upstream redirect rejection, oversized request, concurrent request 429, timeout and subsequent recovery. The app's ordinary Vitest suite is separate.

## Actual local live smoke

On the 30 December 2026 cloud VM, the new loopback-only production Bun server served the verified `0246774` runtime build and actual official Minico through a separate loopback port. A real 390×844 browser opened the production game, saw actual health ready, typed an Arthur question, and received one actual HTTP200 response from Minico. Blood accepted exactly one interview journal command and the recorded statement appeared. Browser send→accepted journal was 9.809 s; native reported 9.642 s (315 prompt / 37 predicted tokens). This is one actual integration smoke, not an inference speed comparison. No external requests or browser exceptions; both owned servers stopped. The five independent local HTTP contract tests and 36 assertions passed. No public URL was created.
