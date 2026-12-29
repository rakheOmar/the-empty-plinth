# Lazy 3D startup: measured results

**Scope:** exact production build at f361f4d, matched control and candidate, with the neutral-witness still helper and three WebP assets held constant. Lazy source merged as ab31d52. No model inference in these tests. All results below are actual controlled Chromium browser observations or measured emitted bundle sizes; no claim of a universal 10× speedup.

## What changed

Previously the App imported the entire Three.js renderer through the runtime hook, even for an explicit Still visit. The stage host now owns the same existing still-swap controller until 3D is requested. It loads the renderer chunk and manifest together after the default 3D mount or an explicit 3D selection; the full stage still owns GPU capability, camera, asset and context recovery decisions. There are no additional WebGL probes. No renderer, cast manifest or GLB load is initiated by an initial explicit Still user. The renderer takes over the same fallback display on handoff.

## Exact built output

Production module graph from Vite's generateBundle plus emitted file byte counts. Gzip values use Node zlib default gzip, applied consistently to the final files (Vite's reporter uses slightly different compressed estimates).

| JavaScript path | Control | Lazy candidate |
|---|---:|---:|
| Mandatory entry (raw bytes) | 1,356,067 | 698,557 |
| Mandatory entry (gzip bytes) | 375,806 | 211,392 |
| Deferred renderer (raw bytes) | — | 660,042 |
| Deferred renderer (gzip bytes) | — | 165,820 |
| Entire 3D JS total (gzip bytes) | 375,806 | 377,212 |

Mandatory gzip falls 43.75% (1.78× smaller); full 3D gzip increases only 1,406 bytes (0.37%). The separated stage contains all Three vendor modules; mandatory entry has no Three vendor modules and HTML contains no stage modulepreload. The explicit Still path also skips the 17,558-byte raw cast manifest (2,308 bytes gzip before HTTP overhead).

Original 7c3f2cb before the witness still patch emitted index-BDIBW4qw.js, 1,354,531 bytes raw / 375,249 bytes gzip. Paired measurement here uses the identical f361f4d still implementation on both sides, not that earlier build.

Emitted JS SHA-256:
- Control index-D6jBUK8u.js: e70f352978791afac7a969d5c14cf6f29673f85a499b240db2735a4940c4eb8c
- Lazy index-YUg10pzX.js: c45a7db4a3a04006f191a228c4e5edfddca5575f76a12e842f051fd07008a6b8
- Deferred stage-DpMLZdPH.js: efb088a5d7cbf01e42f12f1d4ae3cc21ac893eff563d704de9aef973a9eca3f8

Paired stage source SHA-256 8ac92ee701ed02910c540aa71f703ef80194d932babf8ded9fd38c1436e376d4 and still-swap source SHA-256 56f75d904bc85e57622f355744539bb342627bfe516f2076055b2ab437cd46b0.

## Actual controlled browser test

Four fresh contexts, two alternating cold pairs (control → lazy, then lazy → control). Same machine, viewport 390×844, DPR 1, headless Chromium, simulated 4× CPU slowdown, 1.5 Mbps download, 150 ms latency. Identical gzip HTTP serving, cache disabled, reduced motion, audio muted. Minico health returned controlled 503, no model request. Measurements are explicit Still mode only.

| Measured metric | Control trial 1 | Control trial 2 | Lazy trial 1 | Lazy trial 2 |
|---|---:|---:|---:|---:|
| JS network transfer bytes (CDP, incl overhead) | 376,051 | 376,051 | 211,594 | 211,594 |
| Completed initial transfer bytes (all resources) | 799,753 | 799,753 | 632,759 | 632,759 |
| DOM shell appearance (ms from navigation) | 4,001 | 5,441 | 3,033 | 2,776 |
| Visible and enabled Skip intro, elapsed wall ms | 5,764 | 7,181 | 5,431 | 4,650 |
| Verified Evidence interaction, elapsed wall ms | 6,571 | 8,366 | 6,146 | 5,800 |

Sample medians: first enabled intro control 6.472 s → 5.040 s (22.1% lower elapsed time; 1.28×), actual Evidence interaction 7.469 s → 5.973 s (20.0% lower), shell 4.721 s → 2.905 s. The Evidence metric includes waiting for initial network-idle, clicking Skip intro, navigating and checking actual Accession card; it is not a standalone click-latency measurement. These are two paired runs on the simulated device, not a universal performance estimate.

Initial JS network transfer fell 43.73%; completed initial aggregate transfer fell from 799,753 to 632,759 bytes (20.88% lower). Control made one cast manifest request per visit; lazy made zero. Across both paths there were zero GLBs before selecting 3D and zero pageerrors. Each visit navigated into Arthur's interview and loaded the actual /fallback/witness-arthur-neutral.webp with the correct witness alt text. The lazy path still made no renderer/manifest/GLB request.

## Real dropped renderer request and recovery

Separate fresh lazy Still context, normal local link: ready notebook opened Evidence. Intercepted only the first actual stage-DpMLZdPH.js request, returning net::ERR_INTERNET_DISCONNECTED. The proper archive still remained visible with “3D room unavailable. Choose 3D to retry.” The Evidence page retained Accession card and “3 items · Saved”; no GLBs had been requested. A second 3D selection re-requested the same chunk, HTTP 200, 166,065 network transfer bytes; mobile desk, Arthur and mug GLBs loaded, and the WebGL scene became active. The same Evidence page, Accession card and three saved exhibits were visually present. No pageerrors. This is a real Chromium request-abort/retry result, not an assumption that every browser/module-cache policy will retry the same way.

The harness's raw retained:false field uses the first matching “Accession card” text, which can be hidden inside the collapsed exhibit register. Both actual saved failure/retry screenshots show the visible Accession card title and the identical “3 items · Saved” header; verified visually, not by editing the raw field. This verifies the observed fresh case and selected route, not preservation of every possible long-history draft.

## Reproduction

The included measure-build.mjs accepts an output label and produces the complete manifest, module rendered-length/import graph, raw and gzip sizes; run from the corresponding checkout with Vite dependencies installed. browser-qa.mjs takes control dist, candidate dist and output JSON, uses fresh local servers with identical gzip serving; set PLAYWRIGHT_PATH and CHROMIUM_PATH for a separate browser environment. The raw data is unchanged. Actual screenshots are preserved privately in the verification archive (not committed to source). New host/still/assets scoped Vitest: 18/18; isolated TypeScript check passed before browser run.

## Conclusion

Keep this measured optimization: explicit Still avoids the 3D transfer and graphics setup completely; default 3D retains the existing rendering behavior with an additional asynchronous chunk. The demonstrated startup gain under this slow mobile simulation is worthwhile but not 10×. A hardware GPU, real device, different HTTP caching, and other network conditions may give different timings.
