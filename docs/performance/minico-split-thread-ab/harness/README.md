# Split generation / batch thread A/B (prepared, not yet executed)

Previous shared-VM pilot found 2 threads sometimes decoded faster and 4 prefilling faster, but high host-wide CPU steal confounded results. This test separates generation from batch threads without touching app defaults. Frozen exact commit `4c532eff6156c6cce57c54dfcff065e3258988cb`; 11 relevant files matched Git SHA hashes in `prepared/snapshot.sha256`; compiled Blood and current case/policy, official Minico M2.1 Q4_K_M and CPU llama.cpp b13368. No model call now. No production source, case or server config changes.

## Controlled bounded design

- Baseline `-t 4 -tb 4` versus candidate `-t 2 -tb 4` through existing launcher environment. 4 batch threads both. Same 8k context, one slot, 512 MiB cache RAM, CPU-only, pinned official model/server, private loopback.
- Two real prepared Blood contexts from fresh untouched fixture engines (search security first): neutral Arthur badge direction question with door exhibit, schema permits only `statement`; and genuine nine-cell Arthur reconstruction with signed duty sheet, actual reconstruction schema. No synthetic previous witness commitment. Both exact prompts and schemas saved.
- Pair 1: fresh baseline server then fresh split server, each run neutral then reconstruct. Pair 2: fresh split then fresh baseline (counterbalanced), each reconstruct then neutral. Exactly 8 planned actual completions, no retries or synthetic fallback. Use seed42 for both arms and cold `cache_prompt:false` to remove reuse confound; neutral production normally unseeded, these are experiment-only controls. Same actual production sampling/budget/stop/schema, compare content as well as latency. Validate through actual `prepareTestimony` parser and `witnessCommit`/fresh Blood engine; neutral produces one actual spoken turn and reconstruction nine slots. No direct mutation from handcrafted model output.
- Native wall, prompt eval/decode wall + token counts, ms/token, actual cache_n, server RSS/HWM, aggregate CPU-steal share during request from `/proc/stat`, startup separately, raw actual outputs and validation. Match only the same fixture and pair with both legal and cold. Host-wide steal is not a per-process timestamp nor guarantee of controlled hardware. Output length may differ even fixed seed; compare wall and per-token timings, inspect actual replies for factual quality, not simply JSON legality.
- 4 GiB minimum available RAM, own benchmark lock, fresh local server each arm, 25s startup/60s per-request/6 minute global cap, kill only own child before next arm. Timeout/missing/illegal result preserved; no claim from incomplete pair. Estimated 2–4 minutes on observed 4-thread VM (8 calls, likely ~6–20s neutral and ~16–30s reconstruction each, four server starts), but shared CPU steal can stretch to cutoff. Don't start until root's explicit exclusive model slot handoff; no browser or builds concurrently.

**Pre-registered decision:** do not change 4-thread default based on legality or faster decode alone. Must see all 8 legal, zero cache, both matched pairs consistent wall improvement on representative workloads (aim ≥10% median, neither workload regresses >10%), comparable host steal (roughly within 10 percentage points per pair), no factual/quality regression or misleading shorter output. Even two positive pairs are screening, recommend further matched repeat if host noisy. No extrapolation to other hardware and no fabricated speedup from prior pilot. A negative/ambiguous result means keep defaults.

## Preparation passed (zero inference)

```bash
cd project
../../toolchain/bun/node_modules/.bin/bun --tsconfig-override tsconfig.app.json ../benchmark.ts --prepare-only
```

Neutral 1,318 prompt bytes, exact request SHA `f518c9ef6c6d6b0b1a2bff2fd0224ebe541b4a291945e813fc266d40b260fbd5`, `statement` only. Reconstruction 1,379 bytes, request SHA `b505338f6f73e719d1f5c4b8b83f8d7d141a33966a254858ef6558e79ed3c95a`, `statement` with nine slots. Exact body plan in `prepared/fixture-plan.json`. No HTTP/model/server work was done.

## Actual execution, only after exclusive model handoff

From outer `minico-split-thread-ab` directory:

```bash
cd project
../../toolchain/bun/node_modules/.bin/bun --tsconfig-override tsconfig.app.json ../benchmark.ts
cd ..; python3 summarize.py results/raw.json | tee results/summary.txt
```

If archive extracted elsewhere, set `TOOLCHAIN_ROOT` to existing verified model/toolchain; install exact game dependencies or link an equivalent local dependency set. No inference starts solely by preparation. Existing 4-thread launcher defaults are unmodified; only per-process environment is set by test.
