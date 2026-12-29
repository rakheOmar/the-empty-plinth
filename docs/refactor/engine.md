# Blood engine and TypeScript boundary

## Ownership and confirmed failures

The mutable investigation state lives in Blood. TypeScript marshals commands, presents state and provides Minico transport; it must not invent validation or truth. Before this refactor, the runtime had competing report ownership in App's lastReportRef, Blood's report template and the bridge's synthetic filed flag. Actual native probes confirmed that preview(['recovery']) returned the same public lines as preview([]) even with the public-June finding available; after accepting the privacy promise, a stale unfiled preview could still override the fresh sanitized Blood report. Actual native probes also showed Blood offered and accepted the dispute-motive tactic in Sato's custody-only right of reply, despite the prompt explicitly saying to leave funding out.

The changes are deliberately limited to engine/investigation.blood and the WASM bridge. The current game uses the investigation-prefixed FFI; legacy second_statement/main.blood's old unprefixed timeline/claim game has no in-repo client but is retained as an existing protocol rather than silently removed.

## Changed contracts

- Nonempty selected findings now determine a draft's headline and relevant signed admissions (engine/investigation.blood, report). Empty selection still previews every currently verified finding. Available findings remain complete for UI controls; pending/open findings and private addendum retain the original semantics. Filing still rejects unknown, unverified, missing or confidentiality-blocked findings.
- Blood emits a validated filing state delta with the existing top-level file report fields. The bridge consumes this delta and removes it from the displayed report; it no longer assumes filing succeeded by manufacturing the state flag. Returning a small delta preserves filing on large legal transcripts without serializing an extra full state. A stale unfiled report can no longer override a live preview. Filed reports remain historical immutable records; later discoveries do not silently rewrite history. App explicitly owns whether the user is viewing a fresh selection preview or a filed record.
- Blood returns machine-readable invalid-placement or panel-conflict error codes, with the existing human messages preserved. Only the latter is eligible for Minico's one automatic repair retry. No mutation is attempted for either rejected response; state is retained.
- Blood excludes dispute-motive from the custody-only right of reply. Other defensive tactics remain intact. Selecting the same invalid tactic directly cannot bypass the allowed-options gate.
- The bridge supplies stable witness_id and typed recent_turns. Blood still supplies recent_dialogue text for older consumers, but Minico can avoid ambiguous splitting when user questions or answers themselves contain the old delimiter. Existing facts and last-three-turn policy are unchanged.
- The already measured small read-only projections remain scoped to leads/cards/preview; all mutations and direct context/inspect/file run with complete source/state. Arthur's current board is selected from the two already derived pass boards, avoiding a redundant traversal. A broad reimplementation of read rules in TS was explicitly avoided.

## Verification

12/12 focused Blood tests passed on Linux (the earlier native/WASM rules, notebook parity differential, response-cap stress tests, and five new cross-boundary regressions). Added regressions cover selected-only report preview, confidentiality acceptance invalidating stale draft, atomic Blood file delta and prior snapshot immutability, machine-readable errors and state preservation, rejecting right-of-reply motive disputes, selected admission lines, exact typed dialogue with ambiguous embedded delimiters, and pass-scoped exhibit/recent-turn/contradiction semantics.

The Linux native and WASM artifacts were rebuilt using verified Blood 0.0.26 and Debian LLVM 19.1.7 toolchain, no Windows binary overwritten. SHA-256:
- engine/build/engine: ec8f447893410d6980fa112a07d145ff4bce49645412ca9f27fed0aa50dbe43b
- engine/build/engine.wasm: c6fe46db00d8ee144074d21434edb8e5432b2ad7eacd034d3a7bb22a5082c0f0
- engine/build/engine.exe (unchanged original): fc7433ba1365bc05c2d6993e8d1311fb661b42cb5c4a16beec58f138597495dc

The existing Windows binary retains the pre-refactor raw CLI protocol. Browser gameplay uses the rebuilt portable WASM. Rebuild Windows natively with Blood 0.0.26 to get the new file delta/error/typed dialogue fields on Windows CLI; do not claim the original Windows artifact has been updated. The raw native CLI's original stdin cap (262144 bytes) remains a documented limitation separate from the browser's bounded 1 MiB response cap.

## Remaining links intentionally not changed

- Witness unlock, pass and rewind eligibility are still duplicated in the bridge's presentation projection (blood-engine.ts:77–109, 198–233). A future explicit Blood read model can unify them, but must preserve measured small-query performance and avoid fabricating transcript records to calculate capabilities.
- Predicate scopes differ intentionally: confrontation requires the currently presented corroborating evidence, while legal placement choices use exhibits shown earlier in this pass. Keep this distinction rather than unifying mechanically.
- Lead-gate deduction quizzes in src/lib/lead-gates.ts are UI knowledge checks, separate from authoritative engine lead prerequisites. If the quiz is meant to be a hard rule, carry the answer through Blood's typed search command instead of giving the existing UI check false authority.
- Both runner and runner-tip lead to the same exhibit, and visited raw search calls are idempotent. A future provenance model could present a single completed location with multiple routes; hiding it blindly would remove the alternative witness path.
- Three case tips (june-key-context, sato-delay, sato-motive-disputed) have no consumer other than preserved state; their testimony lines do matter. Remove only with a data/compatibility decision, not by deleting the corresponding narrative response.
- Bridge's addedTitles/nextState convenience result fields and largely unused notebook presentation flags are surplus to current app callers but part of an existing typed interface. Retain until all consumers and tests migrate. The raw case's witness brief is kept out of Minico's free-form prompt because it contains unrevealed facts.

## Refactor-only read performance recheck

Before the final isolated context/commit simplification below, the pre-refactor performance-optimized WASM was reconstructed from archived source; its SHA-256 exactly matched 10e678165a359a5b9e121ed20a4f9476adf4cefbd7ea0bddc57ee60c4a5a0b81. Compared it to the rebuilt refactor using the actual complete TypeScript getNotebook method and real Blood WASM in Node, pinned to VM CPU 5. Three independent interleaved trials of 125 samples per side, each with 30 warmup pairs. All 30 complete notebook comparisons (all three witnesses, with and without an archived filed report for five distinct snapshots) matched exactly. Both engines committed the same legal 10/100 short-turn histories; the longer 100/400 snapshots were genuinely committed with the refactored engine and copied into the original for an identical-state read comparison.

Median of each version's three trial percentiles, milliseconds:

| History state | Bytes | Before p50 | After p50 | p50 factor | Before p95 | After p95 |
|---|---:|---:|---:|---:|---:|---:|
| Initial | 153 | 0.0731 | 0.0746 | 0.98× | 0.7098 | 0.6044 |
| 10 normal asks | 3,801 | 0.0772 | 0.0719 | 1.07× | 0.3661 | 0.3497 |
| 100 short asks | 32,691 | 0.0874 | 0.0839 | 1.04× | 0.8978 | 0.9863 |
| 100 long asks | 107,401 | 0.1206 | 0.1061 | 1.14× | 0.8877 | 1.0560 |
| 400 long asks | 427,801 | 0.1722 | 0.1518 | 1.13× | 2.0162 | 1.7530 |

No material read-path regression; the small p95 differences reflect noisy VM scheduling and should not be overinterpreted. This is compared against the already optimized notebook implementation, not the older slow baseline, and is not a whole-app speedup. The reproducible harness and all trial-level results are in engine-benchmark.mjs and engine-benchmark.jsonl beside this document; run with absolute paths to the current project and pre-refactor source directory (the latter must contain src/lib/blood-engine.ts and a rebuilt engine/base.wasm).

## Final isolated interview-path simplification

The full typed dialogue, existing formal statements and evidence view formerly built on every commit even though they were only used to produce context. Context assembly now happens only after commit handling has finished. A single pass-scoped exhibit summary replaces repeated transcript scans for every card and prerequisite. The already computed current board is reused for contradiction; legal slot checks still include evidence shown earlier in the current pass, while confrontation deliberately requires the currently presented supporting cards. The recent spoken turn view starts at the third latest spoken turn instead of cloning every earlier spoken question and answer. Full state, original testimony order and all mutation validation remain unchanged.

An isolated pre/post benchmark ran the real WASM dispatch and TypeScript serialization/parse path on identical legally recorded states, with the same next commit or context query and exact result deep equality. Three interleaved trials (100 samples per version for empty/normal, 60 for 100 turns, 48 for 400 turns), pinned CPU 5, 12 paired warmups per trial. A 46-command actual engine rule trace additionally matched byte-equivalent decoded outputs across both implementations; five fixture states matched exact commit and context outputs. Legal long histories were generated through real Blood commits.

Median per-trial p50/p95, milliseconds. Before is the initial correctness refactor with the previous small notebook projections, after is the final isolated context/commit optimization:

| History | Operation | Before p50 | After p50 | p50 factor | Before p95 | After p95 |
|---|---|---:|---:|---:|---:|---:|
| Initial | Commit | 0.2384 | 0.2292 | 1.04× | 4.2853 | 1.9733 |
| Initial | Context | 0.1937 | 0.2009 | 0.96× | 0.6699 | 1.3042 |
| 10 normal asks | Commit | 0.1994 | 0.2084 | 0.96× | 0.9154 | 0.9040 |
| 10 normal asks | Context | 0.3249 | 0.2941 | 1.10× | 4.4668 | 4.0294 |
| 100 short asks | Commit | 0.8040 | 0.8148 | 0.99× | 4.3470 | 3.9937 |
| 100 short asks | Context | 0.7420 | 0.7077 | 1.05× | 10.2988 | 5.7233 |
| 100 long asks | Commit | 2.6870 | 2.1269 | 1.26× | 14.2559 | 10.4599 |
| 100 long asks | Context | 1.6186 | 1.5505 | 1.04× | 13.0816 | 14.0684 |
| 400 long asks | Commit | 8.1461 | 7.2462 | 1.12× | 34.2053 | 47.4813 |
| 400 long asks | Context | 4.7623 | 4.5778 | 1.04× | 8.1586 | 10.0278 |

Large-state median commits improve modestly; normal-state differences are a few microseconds and tails are noisy (including some p95 regressions). The simpler code is retained for exact behavioral parity and avoidance of unnecessary transcript traversals, not as a fresh 10× claim. This is not a full-app or LLM response-time measurement. The actual test fixtures preserve pass reset, exhibit prerequisites and typed delimiters; the separate 1 MiB stress/cap tests still pass.

Raw trials and harness: engine-context-benchmark.jsonl / engine-context-benchmark.mjs. The before directory must have the initial correctness-refactor bridge and engine/base.wasm (SHA-256 03cadf24e1624c6701de168617e97cae19df0201a9eef54d5d577356d4b1e725); pass the absolute final WASM path as the third argument after the project and before-directory paths. The native+WASM 12-test focused suite passed after installing final binaries.

