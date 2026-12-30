# Transcript avatar rendering: actual stress measurement and exact visual parity

**Decision:** compact the repeated deterministic avatar SVG from 64 opaque rectangles to at most three cached color paths. Keep every transcript entry, no virtualization, no new asset/network request. This targets the repeated avatar subtree, not the model, engine or an app-wide speedup.

## Legal deterministic stress fixture

Source control and isolated candidate base: `14dbc95` (same actual compiled Blood, case data and Interview/Passes). Real neutral Ask commits, one legal rewind, actual checksummed local journal and full canonical replay; deliberately synthetic fixtures, **not model dialogue**. 20/100/512 total actions give 19/99/511 transcript entries and 9/49/255 repeated-question pairs. Two actually held exhibits per turn. The 512-action fixture is 208,439 bytes (SHA256 `dfda098ae26b923ce853de48e491ff6f52f4c5ad6490fb4ca933fdddc87ddc25`).

Initial actual one-core diagnostic (seven warmed SSR repetitions, 15 pure comparison repetitions, not browser timings):

| Actions / entries | 20 / 19 | 100 / 99 | 512 / 511 |
|---|---:|---:|---:|
| Actual Blood journal restore ms | 76.4 | 158.6 | 2,941.2 |
| Notebook projection median ms | 0.183 | 0.083 | 0.093 |
| Pure verbal matching median ms | 0.046 | 0.205 | 2.979 |
| Interview SSR median ms | 71.8 | 109.5 | 802.2 |
| Interview HTML element count | 1,748 | 8,148 | 41,108 |
| Passes SSR median ms | 5.7 | 21.3 | 141.7 |
| Passes HTML element count | 361 | 1,681 | 8,479 |

At the cap the Interview contains 514 identical-pattern avatar instances × 64 rectangles = 32,896 rect elements, 80% of its serialized elements. The comparison algorithm and notebook projection are not the bottleneck; restore is a separate measured cost and validation remains untouched.

## Exact paired replay diagnostics

Same preserved fixture journals, one core, five warmed SSR samples for each size and build. SSR is a rendering diagnostic; the HTML element count below is serialized, not yet browser layout.

| Actions | Interview SSR control → candidate | HTML elements control → candidate | HTML bytes control → candidate |
|---|---:|---:|---:|
| 20 | 58.0 → 13.8 ms (4.2×) | 1,748 → 406 | 131,187 → 47,345 |
| 100 | 201.5 → 44.4 ms (4.54×) | 8,148 → 1,926 | 591,847 → 202,805 |
| 512 | 851.7 → 99.5 ms (8.56×) | 41,108 → 9,754 | 2,965,071 → 1,004,249 |

At the cap 76.3% fewer elements, 66.1% fewer markup bytes. One complete paired replay and deterministic all-character geometry test passed. Optional reversed repeat hit the deliberately set 45s total timebox after candidate 20/100 samples, not a complete second pair; partial repeat raw JSON retained and no fabricated 512 repeat. No change to Passes content or history length.

## Actual Chromium pixels

Rendered the **actual old/new React SVG components**, all 10 cast IDs at 18, 24, 28, 40 CSS px, DPR 1 and 2. Equal integer-aligned backgrounds and dimensions. **80 image pairs, 164,200 RGBA pixels, zero differing pixels, max per-channel difference zero.** Actual full restored offline Interview viewport also pixel-identical: 390×844 (329,160 pixels), both screenshot SHA256 `e83c201a07a2032677a9a3401561971cdd6c011a66f1e68c2fe386fbd1edafa0`. Representative 18px answer avatar crops both SHA256 `ca0d93360f3899588930825442e791cc1f3e53957f0adf9f0580dc6720bdcc5e`, zero pixel differences. Parity sheets and exact per-pair JSON included.

## Actual large-history browser navigation

Frozen builds of the same source (mandatory JS gzip 217,945 → 218,027 B, +82 B). Fresh 390×844 mobile/touch Chromium contexts DPR1, reduced motion, explicit Still; actual valid 512-action local journal restored to Passes. Local app/wasm loaded, then **real network disconnected** before actual Interview navigation. Minico health offline, no inference/completion calls, zero GLB or page errors. Expected offline Still image requests failed identically; both displayed the same fallback and full notebook.

First adverse 4× CPU-control trial: restored all 255 verbal pairs in 36.056s, Playwright pointer navigation timed out at 15s during click action. No matched candidate 4× measurement; **not a 4× speed ratio or physical-device result**. This adverse path prompted unthrottled paired browser testing rather than an unsupported claim.

Actual paired unthrottled browser native DOM button activation, same method for both. MutationObserver marks complete history mounting; forcing panel scrollHeight measures layout readiness; two RAF callbacks provide a subsequent frame-opportunity observation (not FPS/paint instrumentation). Single run per build on managed VM, no actual physical phone performance claim.

| Metric | Control | Candidate |
|---|---:|---:|
| Actual click → full transcript DOM mounted | 2,387.9 ms | 418.2 ms |
| Actual click → layout ready | 2,409.8 ms | 426.9 ms (**5.64×**) |
| Second RAF opportunity | 2,514.1 ms | 484.0 ms |
| End-to-end automation wall from native activation | 2,737.3 ms | 597.5 ms |
| Actual Interview element nodes | 41,108 | 9,754 |
| Rectangles | 32,896 | 0 |
| Avatar SVG instances | 514 | 514 |
| Avatar paths | 0 | 1,542 |
| Actual transcript articles | 511 | 511 |
| Notebook scrollHeight | 151,003 px | 151,003 px |
| First / last scrollTop when reviewed | 310 / 150,679 | 310 / 150,679 |
| Persisted journal actions | 512 | 512 |

Both actual first and last accessible article labels and text match, both scroll endpoints visible, composer editable offline, all responses retained. Pixel-identical viewport proves no visual change. Save restore wall timing 4.790→4.052s not attributed to avatar (initial view is Passes). Measured renderer improvement is the long synthetic Interview navigation and markup; no claim of whole-game or model acceleration.

## Reproduce

Use isolated matching control/candidate checkout with actual engine and case fingerprint. Copy `transcript-stress.bench.ts` into isolated `src/test/transcript-stress.bench.test.ts`; set writable STRESS_DIR, run single-worker Vitest. It creates the three validated synthetic journals and raw baseline. For replay, copy `avatar-replay.bench.ts` into `src/test/avatar-replay.bench.test.ts`, point STRESS_DIR to the same fixture directory and set distinct STRESS_TAG for each timed run. `avatar-export.bench.ts` uses actual old/new component paths as shown in source; adjust only the sibling control import if worktree names differ. `parity.mjs` draws the exported actual SVG, `pixel-diff.py` verifies all paired pixels via Pillow. Browser harnesses take two production dist directory arguments (built with existing lazy-3d-startup measure-build.mjs), use the validated fixture file in the sibling transcript-stress-results folder, and accept optional PLAYWRIGHT_PATH, CHROMIUM_PATH, and STRESS_FIXTURE environment paths (portable copies of the actual harnesses). The throttled failure harness and unthrottled-success harness are separate; do not run model or unrelated benchmarks simultaneously. Scripts are archived diagnostics, not part of normal test execution.
