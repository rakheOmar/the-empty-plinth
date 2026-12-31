# Actual local production static compression

Same exact f0e203f `dist` on two loopback Bun servers; only server static response implementation changed. Baseline copied before edits. Six fresh 390x844 Chromium contexts, ABBAAB, disabled cache, reduced motion, fourfold CPU throttling, 1.5 Mbps downstream, 150ms latency, Still mode, controlled offline Minico health. Real navigation to Skip intro then Evidence and visible Accession card. No model completion, external request, overflow or page exception. Baseline entry, CSS and WASM shipped as identity; candidate received actual Brotli. Built content unchanged. First attempted harness was stopped before data because tab-role locator was inappropriate; retained script/log, fixed navigation to existing keyboard route and reran all six.

| Measured | Baseline | Candidate | Difference |
|---|---:|---:|---:|
| Mandatory JS/CSS/WASM actual encoded bodies | 1,300,200 B | 357,000 B | 72.54% fewer |
| Initial CDP encoded bytes, all completed responses | 1,582,490 B | 639,538 B | 59.59% fewer |
| Intro ready median | 10.731 s | 5.695 s | 1.88x |
| First Evidence median | 12.213 s | 7.215 s | 1.69x |

Intro raw A: 10.494, 10.879, 10.731 s; B: 6.689, 5.294, 5.695 s. Evidence raw A: 11.620, 12.689, 12.213 s; B: 8.095, 6.622, 7.215 s. Six of six passed. One server construction observation 7.1 ms baseline vs 36.9 ms candidate (not a stable benchmark); earlier separate observation 10.5 vs 99.2 ms. Compression done once per built path, bounded 2 MiB individual and 8 MiB uncompressed total; at most two variants, stored only if smaller. Index alias deduplicated. No GLB/audio/WebP/font compression; no dynamic-model response compression or cache changes. HTTP contract 6 tests/70 assertions checks raw identity/gzip/Brotli decoded equality, quality/wildcard/406, HEAD metadata, content type, original audio and health. No screenshot pixel-identity claim (captures can differ during still/transition timing); no overall inference or public host speed claim.

Reproduce: use a scratch directory `compression-qa` containing the copied server and harness files alongside `the-empty-plinth` and `toolchain`. Start `bun compression-qa/servers.mjs "$PWD/the-empty-plinth/dist"` then `node compression-qa/browser.cjs` with the existing Chromium/Playwright toolchain. Stop the owned server on completion. Original screenshots and raw traces are in the private evidence archive.
