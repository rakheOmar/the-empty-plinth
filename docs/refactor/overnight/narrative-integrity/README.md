# Live novice narrative consistency follow-up

## Observed failures and scoped fixes

Earlier blind browser playtest (six genuine model requests, 11–23 s measured) revealed three separate problems:

1. The authored no-prerequisite `hold-line` tactic had an admission in its description and line, prematurely contradicting the intended original signed account. The exact two-line patch in `hold-line-only.patch` makes it a defensive original duty-sheet statement. No eligibility, trigger, signing or lead grant was changed. Before/after case JSON snapshots are included solely for reproducibility of earlier fixtures.
2. Generated dialogue for a formally chosen tactic sometimes contradicted its authored recorded line. The authoritative Blood patch (separately integrated WASM d99b1b6ba86f65f852a72a19d634e72ad71472687f26256fea2f10d0fc57b5b9) stores the authorized authored line as the formal ASK answer; neutral `statement` still stores genuine generated speech. The client returns the actual committed answer, and the interview view displays an identical canonical line once. Prior raw generated formal content does not enter future context. Its required schema answer is still checked for type, nonblank text and length, then discarded; neutral text retains meta, repetition and disclosure checks.
3. In direct earlier badge/duty questions the weak model repeated an arbitrary signature denial, reversed the documented directions, or chose an unrelated carton tactic. The policy uses the established signature/account for initial shift and follow-up questions, rejects narrow explicit unsupported departures and denial of the signature for generated statement-only answers, and quotes the shown log's actual OUT/IN direction. It rejects explicit reversed log directions without forbidding legitimate witness uncertainty. Specific account-only questions exclude unrelated trace-carton, while precise badge detail questions are neutral-only. Broad open and mixed/true carton questions retain authored available options. No new facts or options are manufactured.

## Actual results

Four sequential unseeded production `runInterviewTurn` calls with the exact integrated canonical WASM, actual official Q4_K_M Minico, and same player texts and security exhibits from the earlier novice screenshot. Three of four committed; a rejected turn remains a failure in this original run.

| Query | Outcome | Wall s |
| --- | --- | ---: |
| Tell me about your shift. | Neutral original account, no premature admission | 19.79 |
| What happened? | Model selected hold-line, but its unused generated prose repeated the previous answer; rejected and state unchanged | 14.64 |
| How do the west door entries fit your signed duty sheet? | Canonical defense recorded once | 19.00 |
| Can you account for the badge entries at 18:42 and 18:46? | Model selected actual trace-carton, canonical line and lead granted, but not a direct answer to badge query | 19.75 |

The raw failure was retained. After discarding formal generated prose (while requiring schema-valid nonblank content), the exact rejected completion was deterministically replayed against the same first-answer Blood state and correctly recorded the canonical defensive statement. This is replay recovery, **not** retroactive live success.

A separate actual targeted badge rerun recreated the same two accepted prior entries, then called Minico once under the neutral-only badge schema. At **18.70 s**, it committed a defensive statement with no unrelated tactic, no tip/signature mutation, and no fabricated badge direction. The witness still evaded answering the exact badge directions; this is improved narrative safety and tactic relevance, not proof that every answer is direct. The known log stays available as evidence. User-facing guidance/record navigation belongs to the separate UI work.

## Validation and scope

43 scoped tests passed (four files, 8.28 s), including actual Blood WASM start, early authored line, no premature exit/signature denial, canonical formal answer/actual output return/recent-turn context, correct badge directions and rejection of known misquotes, direct badge vs carton/broad relevance, proper two-feed signed admission and UI formal-line deduplication. No new runtime dependency. Full combined suite belongs to the parent after other changes integrate.

The preceding `../testimony/` performance study, exact prompt hashes and selected results describe **the previous authored case and policy revision**. This narrative fix changes the original account prompt, case data, and canonical answer persistence; do not claim those historical hashes/latency as newly measured here. Frozen `policy-before.ts`, `case-before.json` and previous model outputs remain for reproduction against the earlier canonical policy/WASM.

Artifacts: `live-rerun.ts/json`, `badge-rerun.ts/json`, `hold-line-only.patch`, `policy-and-client.patch`, `src/test/narrative-integrity.test.ts`. Repository UI dedup and root continuity changes already integrated separately. No relative model or personal data; fixture conversations are fictional and developer-authorized.
