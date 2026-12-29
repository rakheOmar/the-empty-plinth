# Character identity reuse: matched benchmark (recovered summary)

Baseline UI-polish HEAD 3c8fa40e5457e99dd385d18307aedf9850f0c5c7. Original `src/lib/stage.ts` file was recovered from GitHub ref b8327c32, blob 89ac6fe65d7d1dc160db1984d21b144360260727. No GitHub write made.

Production change: identity+tier key, not mode; preserve one loaded character set across Desk and Cast. Same-key in-flight requests share one promise. The latest requested view and mood determine the commit, stale loads are discarded, and partial failures discard completed models. Empty requests clear loading state. Scene teardown detaches active character before discarding to avoid a second discard through the room group.

## Actual live matched timings

Chromium SwiftShader headless 390x844 DPR1, reduced motion, 4x CPU throttling, 5 Mbps/150 ms after identical warm room/witness startup, CPU affinity cores 4,5,7. Chromium CDP requests and actual stage render hook (benchmark-only builds) captured scene UUID, camera, expression, and GPU object counts. Presentation estimate = renderer.render return plus two requestAnimationFrame callbacks. n=3 paired transitions each direction; nearest-rank p95 is the largest sample, not a statistically precise percentile.

| Direction | Baseline two-rAF ms | Patched two-rAF ms | Median speedup |
|--|--|--|--|
| Desk to Cast | 3589.4, 3292.6, 2355.7 | 1375.0, 374.4, 444.5 | 7.41x (3292.6 to 444.5) |
| Cast to Desk | 2005.9, 3400.2, 2797.8 | 579.6, 1028.3, 492.6 | 4.83x (2797.8 to 579.6) |

Renderer-return only (not presentation): Desk to Cast median 3165.7 to 337.2 ms (9.39x), Cast to Desk 2717.1 to 320.6 ms (8.47x). Do not claim 10x visible latency or app-wide speedup. Each baseline switch made two disk-cached GLB requests (Arthur and mug), zero wire bytes; patched made zero. Every patched transition preserved one group UUID, identical scene camera and mood, 24 geometries/25 textures. PIL difference crop (0,65,390,310) was exactly zero for matched initial Interview and Cast screenshots. Offline same-character Desk to Cast completed in 1661.7 ms with zero GLB requests and same UUID. Post-GC JS heap after six swaps 9,932,260 to 9,585,344 bytes, indicative only. No account/database runtime exists in this single-player app.

## Verification

Original 22 tests, typecheck and production build passed for production candidate (before one-line teardown detach). Added six Vitest tests using real Three.js scene/geometry/morph/mixer objects and mock renderer/loader. First run 26 passed / 2 failed: both mobile/desktop 30-cycle tests passed all switch checks but exposed pre-existing double disposal at stage teardown; four race/drop/no-witness tests passed. Added one-line detach before disposal. Rerun was interrupted by the VM outage; do not report this final version all green until rerun. Browser 30-cycle/race stress was stopped to free GPU for renderer agent; only mock tests and completed mobile/offline measurements are established. The VM unexpectedly reset and original screenshots/JSON/logs were lost; numbers were communicated live before reset. This bundle reconstructs measured source and regression test code, not fabricated raw data. The patch includes the unrerun one-line teardown fix.

## Integration

Apply `character-reuse.patch` against original stage.ts (or manually merge with renderer candidate). Copy `stage-characters.test.ts` to `src/test/`; run `bun run test`, `bun run typecheck`, and `bun run build` after integration. No other files modified; no remote action authorized.
