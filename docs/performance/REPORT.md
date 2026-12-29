# The Empty Plinth: first-interaction audio optimization

## Status and scope

Original baseline revision `3c8fa40e5457e99dd385d18307aedf9850f0c5c7`. The first pointer/key interaction previously fetched and decoded **ten raw 48 kHz, 24-bit stereo WAVs**, including a 20-second ambient loop; a typical intro page turn needed only the paper cue and ambience. The patch serves the supplied WAV material as ten MP3s encoded by libmp3lame at 128 kbps CBR, sends the currently requested cue first, and requests only the intended cue plus ambience. The original WAV bytes remain recoverable under `source-assets/audio/` outside Vite's public output. No new audio was synthesized, fetched or added.

This package reconstructs the tested source, unit tests, asset recipe and measured summary after the cloud VM abruptly reset. **The original raw CDP JSONL traces and uncommitted worktree were lost.** Values are recovered from the observations recorded during the runs, not reconstructed profiler traces. The final pre-reset 29-unit-test, typecheck and build passes were observed. The last browser stress rerun after final coalescing was interrupted by the VM reset; the earlier browser stress runs and final isolated A/B did complete. A new restored checkout should re-run the included unit tests and build before shipping.

## Actual production-app results

Cold fresh Chromium browser contexts, identical app comparison harness, static-render route, mobile viewport 390×844, CPU affinity core 6, old-device CPU simulated with 4× throttling, CDP connection emulation 150 ms latency. Times are from captured pointerdown to actual `AudioBufferSourceNode.start()` calls, not request timing or physical speaker/microphone measurements. Runs: three repetitions per arm, medians. No native physical-phone test or whole-app performance claim.

| Metric | Baseline p50 | Patch p50 | Improvement |
|---|---:|---:|---:|
| 2 Mbps, first paper cue | 3.920 s | 0.390 s | **10.05×** |
| 2 Mbps, ambience starts | 32.279 s | 2.214 s | **14.58×** |
| 2 Mbps, first-interaction audio wire | 7,245,978 B | 330,706 B | **21.91× fewer (95.44% reduction)** |
| 2 Mbps, decoded assets | 10 | 2 | 80% fewer |
| 4 Mbps, first paper cue | 2.257 s | 0.367 s | 6.15× |
| 4 Mbps, ambience starts | 17.251 s | 2.312 s | 7.46× |
| 4 Mbps, first-interaction audio wire | 7,246,128 B | 330,706 B | 21.91× fewer |
| All ten eventual file payloads | 7,244,090 B | 412,856 B | 17.55× smaller |

The 2 Mbps and 4 Mbps measurements used the compact lazy-delivery implementation with cue-first request scheduling and callback-compatible decoding, before the final narrowly scoped coalescing and gesture-resume hardening. The initial paper/ambience request path is unchanged by these additions. Final code was separately exercised in the isolated A/B and the final unit tests. At 4 Mbps the speedup is honestly below 10×; at 2 Mbps both user-visible readiness metrics exceed 10×. Do not present this as an app-wide 14.58× speedup.

### Observed repeated samples (paper/ambience seconds)

- 2 Mbps baseline: 3.920/32.279, 3.807/32.176, 4.498/34.551.
- 2 Mbps patch: 0.568/3.091, 0.360/2.214, 0.390/2.149.
- 4 Mbps baseline: 2.764/16.604, 2.257/17.546, 2.060/17.251.
- 4 Mbps patch: 0.313/1.535, 0.367/2.312, 0.868/2.521.

### Fast-link adversarial check

Full-app normal-link runs had sporadic 6–10 s browser decoding/task settling gaps despite completed network transfers, in both variants. The raw median paper time improved 268→98 ms but the raw ambient median regressed 643→6,861 ms across three runs (baseline one 10.8 s outlier, patch two 6.9/9.4 s outliers). The exact cause of the stalls was not proven. These samples are not removed or mislabeled as reliable fast-link improvement.

To test whether MP3/engine code itself introduced a regression, exact baseline and final sound modules were exercised in a minimal browser page with real audio decoding and source starts, five fresh contexts per arm, alternating order, sequential on the same core, without app boot or renderer activity. No errors. Results:

| Isolated actual Web Audio, normal connection | Baseline p50 | Final patch p50 | Improvement |
|---|---:|---:|---:|
| Paper cue starts | 104.9 ms | 33.6 ms | 3.12× |
| Ambience starts | 509.3 ms | 153.0 ms | 3.33× |
| First audio wire bytes | 7,245,858 | 330,682 | 21.91× fewer |

All five paper timings, in paired iteration order: baseline 177.8, 104.9, 123.8, 98.8, 51.3 ms; patch 50.0, 43.4, 31.0, 28.6, 33.6 ms. Ambience baseline 517.4, 509.3, 351.9, 960.6, 230.9 ms; patch 153.0, 250.4, 151.3, 154.1, 148.5 ms. Thus an isolated clean comparison did not reproduce a fast engine regression, although the end-to-end unconstrained app measurements remain noisy and inconclusive. The reconstructed isolated script is included for repetition.

## Fidelity / format

All ten MP3s decoded via FFmpeg to identical PCM frame counts to their 48 kHz stereo WAV masters; 20-second ambient loop exactly 960,000 frames/channel (20.000 seconds). MP3 container metadata shows 20.04 s owing to padding, but gapless decode discarded it. Actual Chromium resampled both variants to the identical ambience duration 19.999977324 s at 44.1 kHz and paper duration 0.520634921 s. Loop end capped at 20 s. Per-cue gain, 90 ms hover debounce, 1.8 s ambient fade-in to 0.075 and .35 s fade-out remain unchanged. PCM comparisons across all ten: RMS delta magnitude ≤0.568 dB, peak delta magnitude ≤0.651 dB, correlation 0.94273–0.99988 (ambience 0.99146), no clipping (highest decoded peak −0.63 dBFS). Ambient seam RMS increased 0.00756→0.01467 before the 0.075 gain. These are objective checks, not a subjective listening test. A portable fidelity script is provided.

The single MP3 format avoids downloading incompatible duplicate variants. Chromium actually decoded all assets. Simulated WebKit constructor plus callback-only decoding used the same real Chromium decoder and passed the browser stress checks before last coalescing/resume hardening; it is **not** a physical iOS Safari test. A new activation can retry resume even if the initial pointerdown's promise stays pending; this has final unit coverage.

## Drop, load, and memory

- Actual app offline before first gesture: both variants advanced the intro to step 3/3, with no page errors. Baseline issued ten failed requests and later token only; no ambient source start observed after eight seconds. Patch issued no fetches while `navigator.onLine=false` and restored token and ambience after reconnect. In this single noisy recovery run, baseline token played 1.058 s after restore; patch token played 2.663 s and ambience 4.183 s. Do not claim patch improved this single token recovery measurement. It restores ambience unlike baseline.
- Actual browser module test under emulated 2 Mbps and 4× CPU deliberately aborted an in-flight ambient transfer and toggled CDP offline/online. Exactly one failed ambient request then one successful retry; no duplicate simultaneous ambience. 100 rapid synthetic gesture-dispatched cues (98 normal, 95 legacy SFX starts with hover debounce), each distinct cue fetched once; normal and simulated legacy runs passed with zero page/unhandled errors. Corrupt-token response triggered one request during a 30-call burst and one retry succeeding; 30 fast mute toggles reused fading ambience, sustained mute stopped it, unmute used the cache, persisted mute across reload produced no audio requests. Final coalescing improvement additionally has a dedicated unit test: 100 cold repeated same-cue calls result in one playback, then 100 warm calls play independently. The last full browser rerun for this final coalescing change was interrupted by VM reset and is not claimed as a pass.
- 22 original gameplay tests plus seven audio tests passed (29 total, five files). Typecheck and production Vite build passed. A known pre-existing large JS chunk warning remained. New tests cover failed ambience while browser is still online, reconnect backoff, callback-only decoding, stuck resume activation, pending-disposal, mute and concurrent cold/warm sound handling.
- The app is single-player: huge account/database test is not applicable. The stress test is rapid interactions instead. The initial decoded PCM buffer count drops from 10 to 2; ambience still decodes into PCM, so do not claim 10× memory reduction. No production telemetry, physical old-device or physical iOS testing.

## Apply and verify

1. Copy `sound.ts` to `src/lib/sound.ts`, `sound.test.ts` to `src/test/sound.test.ts`.
2. Run `bash convert-audio.sh /path/to/the-empty-plinth`: moves existing WAVs to the source masters path and transcodes only those WAVs. Regenerate in place as needed. Expected payloads under original FFmpeg version: all ten WAVs 7,244,090 B; all MP3s 412,856 B; paper 9,260 B, ambience 321,068 B. Source masters are not deleted.
3. Run `python fidelity.py /path/to/the-empty-plinth` (FFmpeg + Python NumPy); verifies exact frame counts of all ten and prints objective metrics.
4. In the project with dependencies installed, run `bun run typecheck`, `bun run test`, and `bun run build`. Verify dist/audio holds exactly ten MP3 files and no WAVs. Rollback by restoring the baseline runtime and moving the original WAV masters back to public/audio; never try to regenerate masters from MP3.
5. To reproduce isolated normal-link A/B, install Playwright Core and @sparticuz/chromium in a toolchain directory. Set `BENCH_TOOLCHAIN` to that absolute package.json, `BENCH_BASE` and `BENCH_PATCH` to baseline/patch checkout absolute paths. Bundle each sound.ts via `bun build --target browser` to `.sound-baseline.js` and `.sound.js` in this recovery folder. Run `taskset -c 6 node ab-fast.mjs` (adjust CPU to an available matching core). Script writes raw JSONL to `ab-fast-results.jsonl`, but the pre-reset raw file is no longer available; the provided `measured-samples.json` preserves the observed values.
