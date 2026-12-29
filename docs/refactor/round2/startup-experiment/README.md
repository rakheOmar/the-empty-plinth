# Startup experiment — rejected for merge

## Method

- Exact prior-round built source, `baseline-r2/the-empty-plinth`, versus isolated candidate with only the attached patch (no application source changes in the shared main checkout).
- Fresh browser context plus disabled HTTP cache for every sample, one headless Chromium 158.0.1 process; viewport 390×844 CSS px, DPR 1, reduced motion, mute.
- CDP 4× CPU throttling, 150 ms latency, 250,000 bytes/s down (2 Mbps), 125,000 bytes/s up. Both versions served by the same Node static HTTP harness with gzip enabled on JS/CSS/JSON/WASM/HTML/SVG. Local Minico health returns HTTP 503 intentionally; no dependency on real service.
- Interleaved order A,B,B,A,A,B, 3 trials each. User-equivalent Evidence navigation via Playwright click after shell, then wait for actual three loaded evidence register buttons and visible loaded evidence still.
- Time origin: document navigation performance clock. Shell is insertion of the Evidence navigation button; notebook-ready is first rendered exhibit row; still-ready is visible loaded evidence route image; FCP is actual browser Paint Timing. Resource timings plus CDP metrics and long tasks retained in raw.json. Chromium reports zero transferSize/encodedBodySize in this environment; byte counts below come from actual JS bytes, compressed using the identical server gzip routine, not Resource Timing.
- The harness was interrupted after 6 static trials to release the shared browser slot. No live WebGL/default-3D performance or failed JS chunk recovery claim. The supplied harness permits live optional trials via TEST_LIVE=1; this is not tested. Script's testRenderMode key was clarified after the run; raw.json mode is the actual stage class, all six samples are explicit static.

## Results, ms (3 observations each)
| Metric | Baseline trial 0,1,2 | Candidate trial 0,1,2 | Baseline median | Candidate median | Difference |
| --- | --- | --- | ---: | ---: | ---: |
| Shell | 2845.1,2823.3,2746.0 | 3005.5,2249.3,1830.2 | 2823.3 | 2249.3 | −20.3% |
| First contentful paint | 3396,2996,2816 | 3224,2320,1896 | 2996 | 2320 | −22.6% |
| Notebook-ready | 4181.7,3972.0,4306.8 | 4822.1,3871.9,3518.8 | 4181.7 | 3871.9 | −7.4% |
| Selected evidence still ready | 4629.4,4584.0,4403.0 | 5566.6,5046.8,4659.6 | 4584.0 | 5046.8 | +10.1% |

No page errors, unexpected request failures, stage timeouts, wrong route or wrong exhibit count in six trials. Nonzero variation and n=3 mean no reliable tail-latency or universal device performance claim.

JS: baseline entry 1,257,474 bytes, gzip 349,793. Candidate entry 597,934 (gzip 184,447; −47.3% gzip), stage chunk 660,785 (gzip 166,095); candidate combined gzip 350,542. The candidate moves the same bytes out of the synchronous entry but still eagerly fetches stage concurrently with WASM, fonts and initial fallback. In candidate trial 1 stage fetch ended 4392.8ms, Evidence image fetch began 4552.0ms; baseline trial 1 Evidence image began much earlier. FCP improved; complete visual readiness got consistently worse. Candidate long-task median totals were higher (1,407ms vs 1,081ms). Device-specific real GPU and default 3D startup remain unverified.

## Decision

Don't merge this patch. Although a 1.25 MB entry split into 0.60 MB entry plus 0.66 MB chunk helps earlier contentful paint, stage is also responsible for visible still route navigation and introducing a lazy two-step dependency delays that behavior. In addition, the lazy-import failure would need explicit recovery validation before release. Meaningful future design: isolate a lightweight still-image controller from Three.js, load 3D only when requested, and validate default 3D parity and dropped module requests. This was not attempted because current UI round should not destabilize existing stage behavior.

Both candidate typecheck and production build passed. Candidate source reverted to baseline after rejection; attached patch plus raw numbers and script preserve reproducibility.
