# Contextual first-pass review: actual browser acceptance

**Runtime:** `31a3c682d81378f8d80abac0365dc9676ccc16e8`.

The contextual cue offers review of an earlier authenticated first-pass response only after a genuine referral yields newly collected shareable evidence. It is optional. It does not itself rewind, attach evidence, prepare a question, or submit dialogue. Eligibility guards exclude untraceable, ineligible, protected or already resolved referrals. The tested commit changes UI, operation capture, referral eligibility and navigation; it does not change authored case facts or compiled Blood engine.

## Genuine provenance, not simulated dialogue

An earlier actual Minico browser run on `e828ccc6e710ffb674f64555fde6633aa099f67c` accepted four searches (security, panel, alley, roster) and a real June Ask with reassure and panel/alley evidence. The genuine question was “How do you account for the two camera records from the corridor and west door?” The accepted option was `point-to-runner`, with recorded line “Ask the person who brought the last apron rack down the corridor. Check when they delivered it.” No confidentiality offer was made. The original run's journal, viewport result, source/engine/case identities, model identity/integrity and native browser capture are retained in `original-genuine-june/`.

The later acceptance did not send new model requests. It used the candidate's actual `openCaseJournal` and `caseRulesFingerprint` to restore precisely those five already accepted commands into separate disposable browser contexts. The real app's WASM replayed them. Actual clicks followed the visible Follow referral, searched `runner-tip`, and opened Review June’s first pass.

## Observed results

Headless Chromium, Still mode, reduced-motion preference, mobile 390×844 and desktop 1365×840. External traffic and Minico blocked. **9/9 named browser checks passed**: four on each viewport plus one fresh ordinary-search negative.

- Follow referral selected and focused real open lead `lead-runner-tip`; no second pass began.
- Actual Search yielded one new exhibit, Setup runner's account, plus the optional Review June’s first pass cue (only this witness). There was no rewind dialog or automatic action.
- Review routed to Passes, panel focus landed, and the genuine original question and recorded statement appeared. The comparison showed Pass 1: 1 record, Pass 2: Not started. Explicit Start second pass for June was enabled and left unused.
- Returning to Interview preserved Pass 1, an empty question, and Attach exhibits (0 attached), exactly matching the pre-review state.
- On each replay, the final journal is precisely the original five commands followed by `{"op":"search","id":"runner-tip"}`. No rewind, commit, attachment or other engine command was added.
- In a third fresh browser context, a normal maintenance search produced a discovery without any first-pass cue.
- Zero completion requests, page errors or external attempts across all three contexts. One blocked Minico health probe per context.

The root's scoped 46/46 tests and TypeScript check passed; this archive contains the actual browser results, not just those scoped assertions.

## Artifacts

- `results/` contains original raw screenshots, exact result JSON for each context, source/engine/case snapshot, build and browser logs, and replay provenance.
- `original-genuine-june/` contains original earlier model-backed journal evidence, not a fabricated transcript.
- `harness/` contains exact archived-revision build/serve script and browser driver.
- `Referral-Pass-Cue.patch` is the exact source diff for tested commit.
- Raw screenshots are unedited. The mobile cue screenshot shows the optional link below the setup runner exhibit; a separate scrolled Passes screenshot shows the original question and response. Neither is a generated mockup.

**Identities:** WASM SHA-256 `bfc13074048d68d4ef61463b92e6b5fcaa67924a50f0683094ae718ced8357a9`; case SHA-256 `61022366b263056bfabc7c53750fc2222518d945786b0ad23a5443771f1f5c32`.
Exact patch SHA-256: `3eea8c1886c78061f6ddfd636688e1efaf6f4f89696accfeaa76e53f77f6d43b`.
