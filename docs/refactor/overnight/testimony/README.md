# Real Minico testimony experiment

## Decision

Retain the tested, case-grounded policy, **not** either wholesale experimental prompt. Blood remains the sole authority on unlocked witnesses, available tactics, shown/collected evidence, allowable placements, signed admissions, confidentiality, and findings. No generated dialogue is fabricated in code. No model, renderer, or network dependency changed. No speed claim for all interactions.

The deterministic baseline audit used 23 contexts actually constructed by Blood WASM through legal game commands; it found prior questions were omitted, an incidental desk-colour question admitted a formal duty-sheet tactic, and malformed spoken answers including model meta text, ChatML control tokens and spoiler-only statements could be recorded. The final candidate retains the actual previous question (bounded) and last three answers, permits a requested verbatim restatement of the latest answer, and leaves contextual followups neutral unless they contain a substantive topic. It quotes dialogue, strips safe simple formatting, rejects model/control/role echo text, and refuses blank spoiler-only neutral testimony before Blood mutates. Valid formal choices still retain their Blood-owned recorded statement if the accompanying spoken answer is filtered.

An explicitly delivery-oriented single-topic carton question can prefer the *already available* trace-carton tactic (statement remains available). Mixed topics retain all original Blood options; unavailable tactics are never granted. Incidental furniture details and ordinary social questions cannot sign a concession or change a populated board. Initial case premise is public, not a hidden answer; normal clues and full existing testimony remain available to relevant prompts. Case-context slot and board strings are more compact.

## Reproduce

- Model: official Minico-M2.1-1.7B-Q4_K_M.gguf, verified publisher SHA-256 0e6f36d8107d553932ed56c4b5f8d045e5b0981dfc3f20b07569d136f04240db. Local llama.cpp b13368 server, CPU only, 4 threads, 8192 context, one slot. No model download is needed for static/replay.
- From project root, use `bun --tsconfig-override tsconfig.app.json docs/refactor/overnight/testimony/eval.ts static docs/refactor/overnight/testimony/static-final.json` to rebuild the 23-case static audit. `eval.ts replay docs/refactor/overnight/testimony/accepted-replay.json` replays the held real completions through the exact final parser/commit and checks request hashes and recorded entry equality.
- For live inference, start the authorized local server, then `MINICO_URL=http://127.0.0.1:8080 bun --tsconfig-override tsconfig.app.json docs/refactor/overnight/testimony/eval.ts live docs/refactor/overnight/testimony/new-real-results.json`. Optional environment controls: TESTIMONY_CASES comma-separated IDs, TESTIMONY_VARIANTS baseline,current, TESTIMONY_REPETITIONS, TESTIMONY_CACHE (0 to disable), TESTIMONY_TIMEOUT_MS. Frozen pre-edit baseline-policy.ts; candidate-v1/v2 snapshots correspond to the original recorded experiment stages. The current policy has exact input hashes of the seven selected real results.

## Measurements

One sample per variant, same model/parameters/context and seed=42, alternating order, production cache_prompt=true (observed cache_n 0 in selected results). Shared VM load was variable. All 14 initial paired and 4 targeted real calls committed through real Blood; this establishes protocol validity, not universal dialogue accuracy.

| Authentic context | Baseline prompt tokens | Selected final | Baseline generation tokens | Selected final | Baseline wall s | Selected final s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vague novice question | 240 | 214 | 59 | 37 | 14.58 | 18.68 |
| Incidental desk detail* | 274 | 188 | 47 | 36 | 11.31 | 11.18 |
| Ambiguous follow-up | 252 | 236 | 76 | 29 | 9.50 | 6.62 |
| Explicit repeat | 256 | 221 | 69 | 35 | 11.52 | 6.01 |
| Shown-carton question* | 396 | 353 | 40 | 38 | 10.86 | 19.20 |
| Reconstruction | 411 | 359 | 111 | 113 | 27.72 | 13.83 |
| Confidentiality offer | 459 | 437 | 51 | 31 | 25.93 | 13.61 |
| Total | 2,288 | 2,008 | 453 | 319 | 111.42 | 89.14 |

*The original candidate made a persona-echo error on incidental desk and chose the wrong formal tactic on the shown carton despite a relevant short answer. A targeted rerun corrected both. The targeted rerun's novice wording was less grounded, so that prompt was deliberately discarded. Its June repeat was valid, but original candidate June was selected because it delivered the same real confidentiality offer more concisely. All selected final prompts, schemas, contexts and recorded entries were verified by hash/equality against their captured actual completion and replayed into Blood. Final actual carton tactic grants its previously authored lead; actual June choice leaves acceptance pending.

The seven selected actual completions have **12.24% fewer prompt tokens** and **29.58% fewer predicted tokens** in aggregate. Total observed wall time was 20.0% lower, but the two repaired scenarios came from a separate targeted run with VM variability, so this is descriptive, not a reliable paired latency multiplier or an end-to-end game speedup. Carton and vague novice timed slower in this sample. No score based solely on selecting a preferred tactic is being called comprehensive model quality. Static final prompt bytes across all 23 authentic contexts: 31,951 → 29,235 (-8.50%), not tokens or latency.

The narrower final policy is measured only for the selected seven contexts; remaining 16 contexts have deterministic request/constraint checks, not real inference quality certification. Full playthrough and cancellation timing require separately coordinated live gameplay tests. Existing client mocks establish no state commit on caller abort, timeout classification and invalid output handling, not native server cancel latency.

## Safety and tests

The existing Minico client test for an unsafe blank neutral statement now expects a model error and no fabricated transcript. Seven dedicated policy tests cover public premise, neutral incidental queries, available direct carton vs mixed/unavailable topics, real previous question + ChatML escaping, explicit repeat, safe formatting and meta rejection, and no blank unsafe neutral commit. Combined policy/client run: 27/27 passed (2.52 s), including existing typed panel-conflict retry and caller-cancel tests. Exact accepted policy SHA-256: 81c3cd49d96d13c514c2ba2e75c55451d254d66b21f8a980b4aa65965d938eb1.
