# Gamer-first overnight development checkpoints

This is a development record, not a claim that the game is finished. Measurements are tied to exact source/rules snapshots and their recorded conditions; experimental changes that degraded gameplay were not merged.

## Verified through `8be04c4` (03:24 IST)

- **Actual Minico:** official pinned M2.1 1.7B Q4_K_M model, local llama.cpp CPU runtime; first live browser novice session made six genuine requests. Concrete defects from the [blind playtest](design-research/playtests/live-novice-01.md) drove improvements rather than cosmetic churn.
- **Fair investigation:** authored formal statements are canonical in Blood, ordinary statements preserve real generated speech; unsupported disclosure and misquoted badge directions are guarded. Revisions affect only the challenged placement and independently supported changes, with necessary coupled withdrawals. The independently tested 408-state/1,372-edge documentary graph retained all five findings before redundant lead visibility was improved.
- **Story:** repaired existing authored identifiers, carton marker, donor request wording and earned custody admission. The reply exposes the precise public draft and required pair of evidence, while unrelated/private material is excluded. A filed report is final, partial filings are valid, and closeout describes only selected outcomes.
- **Trust:** local accepted-command autosave reconstructs the exact Blood state without repeating inference; real-WASM stress restored 512 actions (83.2 KB journal; median 2.745 s in the in-memory Node harness). Incompatible/corrupt saves remain intact until explicit replacement. The browser separately verified evidence and filed-report restore, restart, corruption and sequential stale-tab detection on desktop and throttled mobile ([actual browser QA](design-research/autosave-browser-qa.md)).
- **Sound:** original ambient/suspense mix, lazy optional score, tactile feedback for accepted changes, no audio-error effect on game progression. Functional sound has visual equivalents and decorative sound honors reduced motion.
- **Measured inference:** [17 actual thread/cache test completions](performance/minico-thread-pilot/README.md) were all legal. Four threads remained the practical default on this shared VM, not a universal hardware recommendation. Identical prompts reused cache; realistic changed prompts did not. Lower checkpoint spacing failed to improve that result. No app-wide speedup is claimed.
- **Validation:** 212 tests passed, one opt-in stress test skipped in the ordinary suite and passed separately; TypeScript and production build passed on `7c3f2cb` (the next commit added benchmark documentation only).

## Follow-up

- `40ca154`: desktop and 390×844 mobile browser QA recorded, with the actual prior accepted `bda4307` snapshot and explicit 4× CPU / 150 ms latency / 1.5 Mbps test conditions.
- `f361f4d`: genuine neutral Arthur, June and Sato stills captured from the existing stage and GLBs; 155,808 bytes total, lazy individual frame ~50–53 KB. No model geometry changed. The [capture manifest](design-research/witness-stills/capture-manifest.json) records original asset hashes and zero capture errors.
- `aaf5263`: the formal-empty inference optimization was **rejected**. Eight real paired calls were legal, but the candidate lost meaningful custody admission and its lead; the one equivalent formal response emitted fewer tokens without a wall-time improvement. The [raw experiment](refactor/overnight/formal-empty/README.md) is retained, not used by the app.

See [recovery procedure](recovery/LOCAL-HISTORY.md). Native Linux and WebAssembly artifacts correspond to accepted Blood source; rebuild the legacy Windows executable on that OS before native tests.

- `ab31d52`: lazy-load Three.js only for 3D; [actual paired mobile startup tests](performance/lazy-3d-startup/README.md) reduced mandatory JavaScript transfer 376,051→211,594 bytes (43.7%); measured ready median 6.472→5.040 s across two alternating cold pairs, not a universal speed claim. The actual browser recovered a dropped renderer request without losing the evidence route or saved records.
- `cf6d4cb`: cancel an in-flight interview before a Blood commit, preserve the draft and prior evidence, and ignore late responses. A recorded mutation cannot be canceled or repeated. [58/58 scoped assertions and TypeScript passed](design-research/interview-cancellation.md); actual held-transport browser acceptance remains separate.
