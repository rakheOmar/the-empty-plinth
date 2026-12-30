# Native Minico changed-turn prefix cache microbatch: partial, rejected

**Decision: keep native default `-ub 512`.** The native mechanism is verified, but the controlled latency/quality experiment was not completed. Four of a planned maximum eight real requests completed, all legal and semantically appropriate. Parent-requested halt after an actual generated answer varied with microbatch size and caused a different next-turn request body. No app code, prompt, runtime setting, model, grounding rule, or saved-state change was made.

## Frozen inputs and procedure

Exact source snapshot `af94b83f5e437f1ea561b0ce65d694b038aa576c`; all 11 relevant hashes verified at launch (`prepared/snapshot.sha256`). Actual Minico M2.1 1.7B Q4_K_M GGUF SHA256 `0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db` with official llama.cpp b13368 CPU server. Fresh private native process per arm, t/tb=4, context 8192, cache ram 512MiB, same schema/options/seed42, only ubatch 512 vs 224, real Blood context and committed previous model answer. No synthetic testimony. Same-pass arm order default→224; planned two-pass counterbalance 224→default. `benchmark.ts`/`README.md` document exact command and constraints. `results/raw.json`, `results/console.log`, `results/summary.txt` and full native per-session logs preserve measured evidence. CPU steal shares derive from aggregate host counters, not precise per-core contention.

## Completed actual requests

| Scenario / arm | Turn | Wall s | Prompt tokens / s | Decode tokens / s | `cache_n` | CPU steal | Peak RSS MiB |
|---|---|---:|---|---|---:|---:|---:|
| Same-pass default512 | A | 7.993 | 325 / 4.684 | 35 / 3.303 | 0 | 14.36% | 1980.8 |
| Same-pass default512 | B | 14.894 | 358 / 10.281 | 28 / 4.604 | 0 | 25.44% | 1989.4 |
| Same-pass ub224 | A | 11.542 | 325 / 4.502 | 42 / 7.028 | 0 | 17.73% | 1967.5 |
| Two-pass ub224 | A | 8.701 | 318 / 5.557 | 35 / 3.140 | 0 | 13.77% | 1963.8 |

A for same-pass used identical prompt and completion parameters other than ubatch. Default actual record: `18:42:00 out and 18:46:00 in.` Candidate actual record: `Badge #04 was logged out at 18:42 and in at 18:46.` Both correct and accepted by production parser and actual Blood. Candidate response is longer, changes subsequent actual prompt (358 vs 363 tokens), and has different host steal. The candidate B was intentionally skipped, not coerced into an artificial previous turn. Matched default B about the bearer answered `It does not say who wore it.` No unsupported identification. Two-pass A was actual authored hold-line with no evidence shown: `I stayed at the desk from six until eight. That's what I signed.` No leakage, no fabricated model answer. 

## Native mechanism observed, not a completed performance claim

Actual `/tokenize` found same-pass shared prefix 255 tokens. Default512 made its only checkpoint at 321 tokens, beyond the common prefix; native server reported `forcing full prompt re-processing due to lack of cache data` and returned `cache_n=0` for B. Candidate ub224 made two checkpoints at 97 and 321 tokens. The subsequent unmatched candidate B was not sent. Therefore no actual same-pass cache reuse measured for ub224.

Two-pass ub224 cold A made checkpoint90 and checkpoint314; actual B request started after legitimate rewind/search with 578 tokens, shared LCP145. Native log shows `restored context checkpoint ... n_tokens = 90, n_past = 90` and `cached n_tokens = 90`. This demonstrates a realistic checkpoint restoration before divergence. The command was interrupted in B's prompt processing before a response; no timing response, no completed `cache_n` measurement or B semantic/commit validation. There is no paired baseline two-pass result in this run.

The experiment was externally interrupted once terminal output/log review revealed the unmatched same-pass body, after the harness had automatically started the independent two-pass arm. Four completions in the last persisted snapshot elapsed 62.52s; the native server and benchmark process were stopped (`Ctrl-C`, exit 130), own stale lock cleared after termination. Raw `interrupted:false` is the last pre-signal checkpoint, **not** evidence of a successful run. Three server sessions only; no further actual complete response was measured. Partial native logs remain intact.

**No end-to-end speedup demonstrated.** Smaller ubatch affects numeric sampling even under fixed seed; no equivalent B is available for same-pass wall comparison. Candidate A wall was larger with extra decode tokens/host steal variation despite modestly faster prefill, and two-pass completion absent. Reattempt is only warranted for a separately approved controlled design using an actual canonical/formal first answer in each sequence so B remains identical, measuring full quality/wall/RSS and matching host load; no need to pursue unless it becomes a meaningful product priority.
