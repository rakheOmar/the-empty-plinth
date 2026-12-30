<img src="public/assets/icon.svg" width="56" height="56" alt="The Empty Plinth">

# The Empty Plinth

An interactive civic-hall mystery pairing a deterministic **Blood** WebAssembly rules engine with **Minico M2.1** live witness inference, a **Three.js** 3D desk & 10-character cast, **earshot** sound effects, and a **React + TypeScript + shadcn/ui** interface driven by an explicit finite state machine.

## Project layout

```text
engine/     Blood source (.blood) and compiled WebAssembly (build/engine.wasm)
src/        React views, case data, session state, engine/service boundaries and Vitest tests
public/     Static runtime assets served verbatim by Vite (assets/, cast/, fallback/, audio/)
source-assets/  Original WAV masters (never served or fetched by the runtime)
docs/       Design, screenplay, 3D prompt, performance evidence and refactor decision log
```

## Run the web app

```powershell
bun install --frozen-lockfile
bun run dev
```

Use Bun 1.5.0 (the checked-in text lockfile was migrated from the existing npm lock without changing dependencies). Open `http://127.0.0.1:5173`. Add `?render=static` to force offline Cycles stills.

## Live witness AI (Minico)

Serve the [Minico M2.1 Q4_K_M GGUF](https://huggingface.co/Mincofficial/Minico-M2.1-1.7B-GGUF) with `llama-server` on `http://127.0.0.1:8080` (proxied at `/minico` by Vite). The documentary investigation remains fully playable when Minico is offline. For reproducible Linux local installation (pinned GGUF and llama.cpp checksums), see [verified Minico setup](tools/minico/README.md). For production reverse-proxy setup, environment variables, and error handling, see [Minico deployment](docs/refactor/services.md).

## Tests & build

```powershell
bun run typecheck
bun run test
bun run build
```

## Rebuild the Blood engine

With [Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) and LLVM/Clang/LLD installed (Windows SDK only for Windows native builds):

```powershell
cd engine
blood build second_statement --emit cdylib --target wasm32 -o build/engine.wasm
```

For an optional native CLI, run `blood build second_statement.main -o build/engine` on Linux, or use `build/engine.exe` on Windows. The native executable is not required by the web app, but the native parity tests require a current executable for your OS. Rebuild it from current source rather than relying on the legacy Windows binary.

Start with the [overnight change summary](docs/OVERNIGHT-CHANGELOG.md), [refactor decisions](docs/refactor/DECISIONS.md) and [verified backup recovery](docs/recovery/LOCAL-HISTORY.md). Raw performance and rejected experiment artifacts under `docs/` are evidence for reproduction, not runtime modules; read their README summaries first unless investigating the exact measurement.
