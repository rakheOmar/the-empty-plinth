# Minico thread and prompt-cache benchmark (prepared; not yet executed)

This isolated harness uses the already verified Minico M2.1 Q4_K_M checkpoint and official CPU llama.cpp b13368 server, the exact app's current Blood wasm and testimony policy. It performs **zero** model work with `--prepare-only`, which verifies that both actual engine contexts can be prepared. Run actual inference only when the shared VM CPU/model slot is available.

## Method

- One localhost llama-server at a time; threads generation and prefill swept jointly: 2, 4, 6, 8 in ascending order then reverse (two rounds by default). Fresh process per configuration/round. 8192 context, one parallel slot, zero GPU layers, 512 MiB cache RAM; refuse to start if memory available is below 4 GiB. Stop owned child before next configuration; lock prevents overlapping copies of this benchmark.
- Fixed actual coherent case fixture A: start Blood, search security, show legal door exhibit, ask Arthur a substantive starter question. B includes a deliberately synthetic, legally recorded prior response for experimental repeatability and asks a second real substantive question. The synthetic seed is a test fixture only, not an actual Minico result or user case.
- Each server session runs: fresh cold-A with cache enabled (fresh server so expect cache_n=0), exact repeat-A with cache enabled, related-B with cache enabled, and cold-B forced `cache_prompt:false`. Compare identical prompt A vs A and B vs B, not unrelated prompt times. Exact-repeat is an upper bound on cache benefits, not typical gameplay. Related B reflects genuine context change after a witness statement.
- Keep exact current policy sampling, schema, stop tokens and answer budget; fix seed=42 **for reproducibility** only. Different CPU batch sizes/cache reuse may still yield different model text even with fixed seed, as explained by the [pinned official server API documentation](https://github.com/ggml-org/llama.cpp/blob/b13368/tools/server/README.md). Only compare completed valid outputs; validate each via actual policy parser, confidentiality filter, and fresh Blood WASM commit. A legal output must commit exactly one new turn. Do not claim identical output if the text differs.
- Record end-to-end native `/completion` wall clock, `timings.prompt_ms/prompt_n/prompt_per_second`, `predicted_ms/predicted_n/predicted_per_second`, actual `cache_n` and response token counters, so prefill, decode, and cache are distinct. Include per-request host CPU steal proxy, load and server RSS/HWM. Capture native errors, timeouts and rejected state transitions. Use app's 60s deadline. If timeout/connection failure, close child before other requests (server might still be computing).
- No inference budget/JSON grammar shortcuts, no external network, no second model or global code edits. No process is started solely by preparation. Timing samples are highly variable on this shared VM; two rounds are screening only. Once a promising configuration emerges, repeat 3+ interleaved A/B baseline/winner in isolation before recommending default changes. Do not extrapolate to other CPUs or user devices.

## Preparation (already passed)

From `the-empty-plinth`:

```bash
MINICO_BENCH_OUT=../toolchain/minico-thread-benchmark/prepared \
 ../toolchain/bun/node_modules/.bin/bun --tsconfig-override tsconfig.app.json \
 ../toolchain/minico-thread-benchmark/benchmark.ts --prepare-only
```

This returned actual policy contexts A: 1538 UTF-8 bytes, options statement/hold-line/trace-carton; B: 1671 bytes, one prior spoken turn, options statement/trace-carton. No HTTP model calls were made. Exact generated fixture prompts/schema are saved in prepared/fixture-plan.json.

## Execution (only after CPU handoff)

```bash
# Full screening: 2 rounds × 4 thread settings × 4 completions = 32 requests
cd the-empty-plinth
MINICO_BENCH_ROUNDS=2 MINICO_BENCH_THREADS=2,4,6,8 \
  ../toolchain/bun/node_modules/.bin/bun --tsconfig-override tsconfig.app.json \
  ../toolchain/minico-thread-benchmark/benchmark.ts
# Output path printed first; summarize:
python3 ../toolchain/minico-thread-benchmark/summarize.py path/to/raw.json
```

For a shorter pilot use MINICO_BENCH_ROUNDS=1. For confirmation choose a subset, e.g. MINICO_BENCH_THREADS=4,6 MINICO_BENCH_ROUNDS=3. Each configuration starts the pinned `run-minico.sh` launcher in the same command namespace, on loopback. A separate already-running Minico in that namespace must be stopped first; do not run another on a different namespace while agents need CPU. A lock left by an interrupted process should only be removed after confirming the owning process is gone.

No performance result exists until raw data is collected. Report exact sample counts, legality rates, actual cache token reuse, and median/individual wall and throughput; don't present a paper CPU-speedup from thread count.
