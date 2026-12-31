# Performance evidence at the 334-test checkpoint

Measurements are separate controlled experiments, not a combined game-wide speed multiplier. Use their linked raw reports for exact source, environment and limitations. The game is local single-player, so account/database scaling is not an applicable benchmark. The oversized history fixture is deliberately synthetic legal gameplay, not a normal player's dialogue length or a Minico benchmark.

| Improvement | Measured before → after | Scope / limitation |
| --- | --- | --- |
| [Audio first-interaction delivery](performance/REPORT.md) | first cue **10.05×** faster, ambience **32.279→2.214 s (14.58×)**, audio wire **7,245,978→330,706 B** | Historical independent browser A/B at 2 Mbps, 150ms, 4× CPU; lower gain at 4 Mbps, not overall app speed |
| [Blood notebook retrieval](refactor/FINAL-VERIFICATION.md) | **55.05×** at 400 synthetic long legal turns; **5.74×** at 10 normal turns | Historical independently measured optimized WASM; recovered binary matched before structural refactor, later controlled parity/no material normal median regression |
| [Lazy Three.js initialization](performance/lazy-3d-startup/README.md) | mandatory JS transfer **376,051→211,594 B**, ready median **6.472→5.040 s** | Actual Still cold mobile browser, 4× CPU / 1.5 Mbps / 150 ms, two alternating matched pairs, no model |
| [Compact repeated transcript avatars](performance/transcript-avatar/README.md) | synthetic 511-record history **2,410→427 ms (5.64×)**, DOM **41,108→9,754**; warm SSR **851.7→99.5 ms (8.56×)** | Actual unthrottled paired mobile browser layout, same full records, scroll height and pixels; earlier 4× baseline timed out, no matched throttled ratio |
| [Offscreen witness geometry, dirty frame](performance/dirty-offscreen-geometry/README.md) | **19→13 GL draw calls**, **43,076→23,208 triangles** (46.12% fewer) | Actual 390×844 software WebGL stage frame, no-shadow conservative exclusion only; portrait/landscape exact pixels; visible and desktop shadow submissions unchanged; desktop one visible pixel differed, no latency/FPS claim |
| [Reusable character instances](performance/character-reuse.md) | renderer-return Desk→Cast **3165.7→337.2 ms (9.39×)**; Cast→Desk **2717.1→320.6 ms (8.47×)** | Historical isolated browser renderer-return, not visible/presentation or whole-app latency; retained group identity and no extra GLB requests |
| [Health foreground lifecycle](performance/model-health-lifecycle/README.md) | hidden opportunities **3→0 actual requests**, foreground/reconnection immediate **0→1**, stale probe aborted and ignored | Synthetic lifecycle/interval controller in actual Chromium HTTP interception; total fixture requests 6→6, no actual battery or latency ratio |
| [Local production static compression](performance/local-production-compression/README.md) | mandatory JS/CSS/WASM encoded bytes **1,300,200→357,000** (72.54% fewer), intro **10.731→5.695 s (1.88×)** | Six actual alternating throttled Chromium runs, same build, all responses −59.59%; no inference or public-host claim |
| [Actual mobile notebook UI](refactor/mobile-notebook/README.md) | same 44px question control now two visible lines; pending testimony body 181→190px (390), 101→110 (320) | Actual six responsive browser runs, held transport, no native OS keyboard or inference claim |

## Experiments rejected rather than claiming false wins

- [Route-group splitting](performance/route-group-rejected/README.md): mandatory bytes down, first Interview interaction slower in actual paired trials.
- [Minico split generation/batch threads](performance/minico-split-thread-ab/README.md): legal outputs, inconsistent paired wall results; 4/4 default retained.
- [WASM mutation high-water allocation](performance/replay-output-highwater-rejected/README.md): repeated dispatches 325→2, but guarded uninstrumented wall median got worse and shared host steal varied; no runtime change.
- [Native physical microbatch](performance/minico-prefix-ubatch-rejected/README.md): actual earlier checkpoint restored during partial call, but the different first answer changed the next prompt and prevented matched results. Default retained, no speed claim.
- [Arthur shelf-response candidate](design-research/shelf-observation-rejected/README.md): actual detailed answer incorrectly attributed an observation to the witness; fresh baseline was more cautious. No policy change.

## Current correctness and player outcome

At `f0e203f`, 334 tests pass (one optional stress skipped in ordinary suite, previously passed separately); TypeScript and production build pass. [Full actual current mobile case](testing/full-current-documentary-mobile-qa.md) earns and files all five findings in 13 searches plus one filing, with identical reloaded report. The exact offline Blood graph remains 408 states / 1,372 transitions and all five proof paths. Five independent simulated first-time playtests used actual Minico; the fifth voluntarily followed a referral, started a second pass and repeated the question with different exhibits, earning two findings without filing. Actual local shared-VM model replies can still take tens of seconds; there is no established overall inference speed gain. Use the pinned setup and optional Windows local GPU instructions, not speculative model substitution.
