<img src="public/assets/icon.svg" width="56" height="56" alt="The Empty Plinth">

# The Empty Plinth

An interactive civic-hall mystery pairing a deterministic **Blood** WebAssembly rules engine with **Minico M2.1** live witness inference running directly in the browser via **ONNX Runtime Web (WebGPU)**, a **Three.js** 3D desk & 10-character cast, **earshot** sound effects, and a **React + TypeScript + shadcn/ui (Base UI)** interface driven by an explicit finite state machine.

## Project layout

```text
engine/     Blood source (.blood) and compiled WebAssembly (build/engine.wasm)
src/        React views, case data, session state, engine/service boundaries,
            browser ONNX runtime (lib/browser-minico/) and Vitest tests
public/     Static runtime assets served verbatim by Vite (assets/, cast/, fallback/, audio/)
            including Minico license and credits (assets/minico/)
source-assets/  Original WAV masters (never served or fetched by the runtime)
docs/       Design, screenplay, 3D prompt, performance evidence and refactor decision log
```

## Run the web app

```powershell
bun install --frozen-lockfile
bun run dev
```

For a fresh Linux cloud machine, the [verified recovery bootstrap](tools/recovery/README.md) installs pinned local tools and optional model/browser/build without publishing or starting a server.

Use Bun 1.5.0 (the checked-in text lockfile was migrated from the existing npm lock without changing dependencies). Open `http://127.0.0.1:5173`. Query flags:
- `?render=static` forces low-bandwidth archive stills instead of the live 3D scene.
- `?minico=browser` (default when `VITE_MINICO_BASE_URL` is unset) uses on-device browser ONNX inference.
- `?minico=server` routes interviews to a local `llama-server` proxy instead of the browser model.

## Play the investigation (no spoilers)

- Search leads and read the actual records; compare two collected exhibits in Evidence. A clue is not automatically proof of a conclusion.
- Interview a witness using your own words, choose which exhibits to show, and follow a genuine referral if offered. Minico generates live dialogue; Blood decides which facts and findings are supported.
- If fresh evidence changes how you read a statement, review Passes. You can explicitly start one second pass and prepare an unmatched earlier question with exactly the same wording, then choose what to show. The two recorded answers are compared honestly; changed wording alone is not proof.
- Keep a separate investigator sketch if useful, and preview a report with only supported findings. A partial report is valid. Filing is final; a confidentiality promise is respected by the public/private report separation.

The notebook uses a minimal white surface with subtle gold-foil borders, **Newsreader** and **Inter Variable** typography, Base UI `Select` controls, and Base UI chat primitives for the interview transcript and composer. On mobile, swipe the notebook tab rail or use Views/Expand for more reading space. Still mode uses lightweight archive frames instead of interactive 3D; evidence, interview and report rules are identical. A local case journal preserves accepted actions; an incompatible or corrupt save is retained for deliberate recovery rather than silently overwritten.

## Live witness AI (Minico)

### In the browser (default — no server required)

Select **Enable AI** in the scene HUD or Interview view to download and load the official [Minico M2.1 1.7B ONNX](https://huggingface.co/Mincofficial/Minico-M2.1-1.7B-ONNX) build (~1.4 GB, pinned revision). Model files are fetched in resumable 32 MB blocks, SHA-256 verified, and cached in browser Cache Storage for future visits.

Inference runs locally in a Web Worker using **ONNX Runtime Web (WebGPU)** with grammar-constrained JSON testimony decoding, while Blood validates every turn before recording it. Questions and evidence stay on your device. Requires a recent desktop browser (Chrome or Edge with hardware acceleration) supporting WebGPU `shader-f16` and WebAssembly JSPI.

Model attribution and license files are served at [LICENSE.md](public/assets/minico/LICENSE.md) and [MODIFICATIONS.md](public/assets/minico/MODIFICATIONS.md).

### Optional local server fallback (`llama-server`)

To use an external server instead, set `VITE_MINICO_BASE_URL` or open the app with `?minico=server`, and serve the [Minico M2.1 Q4_K_M GGUF](https://huggingface.co/Mincofficial/Minico-M2.1-1.7B-GGUF) with `llama-server` on `http://127.0.0.1:8080` (proxied at `/minico` by Vite). For reproducible Linux local installation (pinned GGUF and llama.cpp checksums), see [verified Minico setup](tools/minico/README.md). If you choose to play locally on a Windows NVIDIA laptop, see the [optional pinned Windows setup](tools/minico/WINDOWS.md) (upstream artifact hashes verified; physical Windows runtime untested). For production reverse-proxy setup, environment variables, and error handling, see [Minico deployment](docs/refactor/services.md). A bounded [local production Bun server](tools/deploy/README.md) serves the built app and two explicit loopback Minico routes without exposing your project publicly.

The documentary investigation remains fully playable when AI witnesses are disabled, unavailable, or offline.

## Tests & build

```powershell
bun run typecheck
bun run test --maxWorkers 4
bun run build
```

## Rebuild the Blood engine

With [Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) and LLVM/Clang/LLD installed (Windows SDK only for Windows native builds):

```powershell
cd engine
blood build second_statement --emit cdylib --target wasm32 -o build/engine.wasm
```

For an optional native CLI, run `blood build second_statement.main -o build/engine` on Linux, or use `build/engine.exe` on Windows. The native executable is not required by the web app, but the native parity tests require a current executable for your OS. Rebuild it from current source rather than relying on the legacy Windows binary.

For hackathon preparation, use the [spoiler-light demo walkthrough](docs/HACKATHON-DEMO.md), [hosting constraints](docs/HOSTING-OPTIONS.md) and [engineering handoff](docs/OVERNIGHT-HANDOFF.md). Start with the [overnight change summary](docs/OVERNIGHT-CHANGELOG.md), [measured performance scorecard](docs/PERFORMANCE-SCORECARD.md), [refactor decisions](docs/refactor/DECISIONS.md) and [verified backup recovery](docs/recovery/LOCAL-HISTORY.md). Raw performance and rejected experiment artifacts under `docs/` are evidence for reproduction, not runtime modules; read their README summaries first unless investigating the exact measurement.
