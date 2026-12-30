# Rejected: adaptive Blood mutation output high-water capacity

**Decision: do not merge.** Actual profiling confirms 325→2 redundant WASM re-executions disappear on a 512-action case, but uninstrumented matched restore wall results were inconsistent under shared-host load and normal-size benefit absent. Keep existing runtime, exact rules, and save format. No browser/end-to-end performance ratio claimed. No broad batching experiment executed.

## Observed problem and exact scope

On earlier 4× CPU browser stress, 36.056s was time to restored Compare route and all 255 verbal pairs present, not isolated engine replay. Subsequent Interview click exceeded 15s before separate avatar render fix. Older legal Node stress measured ~2.94s replay on the same long synthetic journal. In `openBloodWasm`, 64KiB initial output capacity forces a second full `dispatch_json` any time a mutation response exceeds it; FFI computes full result before checking capacity. Static byte accounting predicted 325 retries, now directly confirmed.

Frozen source commit `19b30b010dc0ddfd0b3b4a2036edca8bb4de9dad` (runtime unchanged from avatar fix), WASM `bfc13074048d68d4ef61463b92e6b5fcaa67924a50f0683094ae718ced8357a9`, authored case `61022366b263056bfabc7c53750fc2222518d945786b0ad23a5443771f1f5c32`, original bridge `328b49f7f329b18ea0cdbaee9dba99b855945194e0ccc761a08979cd614f2ce2`, policy `9fe88b573f4a888a8a09b81eea86dcd16136d4dfc72acc03212e1712a6cd3e8d`, journal `b781301bbede3316e0735bafbb56b0949ca428d0448d3184e932879e486d3dc8`. Exact snapshot hashes retained. Candidate only changes TS wrapper output allocation hint: per-instance mutation-only geometric capacity 64KiB→128KiB→256KiB, hard ceiling 1MiB unchanged; fallback original 64KiB if optional hint allocation fails; two-attempt, zero, overflow, malformed behavior and frees preserved. Read/context capacities unchanged. Final guard learns only from successful state-shaped JSON, never parsed error or unrelated response; start resets. No Blood rule, case data, journal, UI, or live source change. Omitted future mutation op affects capacity optimization only, not result correctness.

## Method and results

Regenerated *current-version* saves through actual normalization/compatible journal from explicit deterministic synthetic command fixtures (not model conversation; no raw saved state trusted). Baseline/candidate actual `createBloodEngine` restore with same frozen WASM, memory-storage adapter, exact current fingerprint; full actual replay/witnessCommit/Blood validations, no model. 20,100,512 actions (19,99,511 records, one rewind) plus fresh case, all exact state/Notebook/resume parity; 512 journal208,439B, final state179,175B. Three counterbalanced matched pairs per size (AB→BA→AB), uninstrumented actual engine restore wall in Bun/Node; notebook projection separate. Separate single profiles instrument nested stages. Initial permissive-hint variant and final guard measured in separate runs; no host-steal recorded in initial run, so no causal claim. Guarded short repeat records aggregate host steal per request, not per-process attribution.

### Initial variant (runtime SHA `6c34a577e5085c16018a67076f41fd3edc2eabdada4861fca8a93bbc8676adf5`)

| Actions | Baseline raw restore ms | Candidate raw restore ms | Medians baseline→candidate |
|---:|---|---|---:|
|0|29.32,19.15,15.43|21.13,23.76,27.51|19.15→23.76|
|20|90.35,96.13,96.23|125.07,103.88,115.41|96.13→115.41|
|100|292.06,299.58,220.60|218.84,282.18,330.39|292.06→282.18|
|512|2505.93,2134.36,1996.13|2006.88,1933.36,1706.87|2134.36→1933.36|

24/24 uninstrumented wall samples exact parity, invalid dialogue save blocked and original preserved both. 512 improvement direction in initial run, but normal-size 20 action regression and no steal data. Do not use this as stable win.

### Final guarded candidate (runtime SHA `a45fc7a387a4b75eca678bb1281fcf8c0c2c9ecb45d71643f9f1d7e29fbbed1f`)

|Actions / pair|Baseline ms|Candidate ms|Baseline→candidate aggregate host steal|
|---|---:|---:|---:|
|20 / 1|80.71|70.57|21.95%→21.13%|
|20 / 2|62.74|68.48|18.46%→22.06%|
|20 / 3|61.75|61.19|25.40%→28.57%|
|512 / 1|2375.34|3129.63|13.14%→20.31%|
|512 / 2|2765.73|3036.86|21.21%→26.20%|
|512 / 3|2771.91|1801.89|18.97%→11.45%|

Medians: 20 actions **62.74→68.48ms**; 512 actions **2765.73→3036.86ms**; direction changes with aggregate host steal. 12/12 uninstrumented parity, two valid-checksum illegal-dialogue fixtures blocked with fresh state/original journal retained. No robust wall improvement; no merge. Previously observed browser restore wall cannot be assigned to this engine stage.

## Actual instrumented stage evidence

Single final-patch diagnostic profile per arm (separate from uninstrumented wall comparison; aggregate steal comparable 12.57% vs12.61%, but still one pair). Nested stage times overlap by definition; do not add them twice.

| 512-action diagnostic | Baseline | Candidate |
|---|---:|---:|
| Whole engine restore wall ms | 2779.58 | 1925.67 |
| Real context read subtotal ms | 914.15 | 727.43 |
| JS witness policy subtotal ms | 56.41 | 37.24 |
| Whole replay verify subtotal ms | 978.75 | 769.52 |
| Mutation subtotal ms | 1661.56 | 1012.62 |
| 64 timer yields ms |112.67|92.68|
| Actual WASM dispatch calls incl. 3 final notebook reads | 1352 | 1029 |
| Extra response-size retry dispatches | **325** | **2** |
| Extra decoded request bytes | 44,471,138 | 226,195 |
| Needed response bytes from out-of-capacity attempts | 39,754,773 | 197,171 |
| Total measured WASM dispatch ms | 1512.12 | 927.85 |
| Retry dispatch time ms (included above) | 483.84 | 2.54 |
| JS stringify ms | 370.34 | 340.35 |
| UTF8 encode ms | 300.86 | 225.06 |
| UTF8 decode ms | 114.88 | 85.89 |
| JSON parse ms | 216.28 | 134.13 |

1027 logical wrapper calls and 106,508,979 JS-encoded request bytes unchanged in both; rejected candidate removes redundant native work but not quadratic full-state/context serialization. First profiled initial variant also observed exact 325→2 retries (one profile baseline2575.73→1462.12ms), showing structural counts repeat while timings vary. No new product-wide claim. Case fingerprint, journal normalization, scheduled yields, policy and final projection measured separately in raw profile. To investigate further, use separate approved profiling/batching design in `restore-replay-profile-plan.md`; no runtime batch attempted here.

## Safety and reproducibility

Final 27/27 focused Vitest across new high-water mocked dispatch/allocation cases, real Blood notebook overflow/ceiling, and case-resume tests. Explicit state-shaped/error/malformed/oversized/stable-two-attempt/fallback behavior tested. Initial raw SHA `b04e0bbb3a90602d41a2fea06d3b6815fa1187f9dfe7800a820f68bd076d4d9f`; final raw `0afbea46e5b6d2f252c90bdacc839a1db31673a7d3dfa30e98e07d91c37f319f`; final unmerged patch `a65dc0e9a8b5018da31dbc2cbe07670b56f99a84914689d77959e216e726422a`. Candidate tests and final patch archived, main untouched. No model/browser or remote changes during this benchmark. Raw source and regenerated fixtures, profile generator, benchmark, summary and all results preserved privately. See plan for actual browser instrumentation separating navigation, replay, projection, React DOM/render/layout; not carried out for rejected runtime experiment.
