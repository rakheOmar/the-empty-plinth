# The Empty Plinth: engineering and demo handoff

Status after nine independent blind playtests and final-report save recovery, shortcut proof-gap, cancellation focus and latest Passes/draft/board corrections, 30 December 2026 IST. This is a private working project, not a publicly deployed or submitted entry.

## What works

- A complete independently playable documentary mystery, five supported finding paths, plus optional genuine Minico interviews, referrals, an explicit second pass, recorded testimony comparison, sketches and report preview/filing. Blood fixes the evidence/proof semantics; generated dialogue is validated before committing.
- The ten-character runtime cast, 3D room/props and lightweight archive stills remain available. Mobile notebook layout, expandable reading, focus, motion preferences, sound activation/muting, loading cancellation, retry and record navigation have actual browser evidence. The runtime cast has not been replaced by a new speculative art pipeline.
- Exact accepted-action local autosave, reload, closed-report navigation and protected private addendum; unsupported clues/identities are not silently promoted into public fact.
- Nine independent simulated first-time players actually interacted with a production browser and genuine native model, not canned answers. The sixth collected all 18 records, sent two actual generations and filed all five findings. Their criticisms drove specific fixes (see [changelog](OVERNIGHT-CHANGELOG.md)): multi-record access, waiting-time preparation without committing, exact proof citations, final chronology and cross-record archive inference.

## Run it locally (Linux x86_64)

Install Bun **1.5.0**. From the extracted/checked-out project root:

```bash
TOOLCHAIN_ROOT="$(cd .. && pwd)/toolchain"
bash tools/minico/setup-minico.sh "$TOOLCHAIN_ROOT"
bun install --frozen-lockfile
bun run build:local
TOOLCHAIN_ROOT="$TOOLCHAIN_ROOT" bash tools/deploy/run-local.sh
```

Open `http://127.0.0.1:4173`; append `?render=static` for the lightweight mode. The documentary game can open while the authentic model warms. Wait for actual **Minico ready** before sending an interview question. Ctrl+C stops both owned servers. Do not also start another model on the same port. The model is separately downloaded and verified (1,099,628,736 B, pinned SHA-256), not bundled. The compiled WASM is included; no Blood compiler needed to play. See [model setup](../tools/minico/README.md), [production runner](../tools/deploy/README.md), and [optional Windows GPU setup](../tools/minico/WINDOWS.md).

For documentary-only local work, `bun install --frozen-lockfile && bun run dev`, then open `http://127.0.0.1:5173`. For Windows use the pinned native model guide and `bun tools/deploy/serve.mjs` after building, not the Linux shell launcher.

## Measured improvements (not multiplied together)

| Workload | Before → after |
| --- | --- |
| Four actual local launches: initial HTTP | 12.199 → 0.550 s (22.17×) |
| Same launch experiment: playable intro | 12.918 → 1.303 s (9.91×) |
| Actual throttled cold first cue | 10.05× faster; ambience 14.58× |
| Long legal synthetic Blood notebook work | 55.05× at 400 turns; 5.74× at 10 turns |
| Actual 511-record synthetic history browser layout | 2,410 → 427 ms (5.64×) |
| Throttled cold JS/CSS/WASM production transfer | 1,300,200 → 357,000 B (−72.54%) |
| Slow mobile actor change | 20.368 → 10.267 s (1.98×); abandoned bytes 936,514 → 0 |
| Initial 3D model wire bytes, same decoded SHA | 6,190,436 → 3,276,956 B (−47.06%) |

See the [performance scorecard](PERFORMANCE-SCORECARD.md) for raw experiment links and scope. No whole-app multiplier, no established Minico inference speed gain. Actual shared-VM native turns vary and can take tens of seconds. Rejected benchmarks and prompt experiments are retained rather than merged for the sake of a number.

## Verification and important remaining issues

417 Vitest tests passed (one opt-in stress case skipped in ordinary suite, previously passed separately), TypeScript and local production build passed; seven separate Bun HTTP tests, 83 assertions. Actual player, compressed network, fresh retry, dropped connection, offline filing and restore tests are linked in the [changelog](OVERNIGHT-CHANGELOG.md). Tests are not proof of every device or visual condition.

The single-player mystery does not have a server account/database workload. CPU inference can be slow and replies can remain evasive; no unmeasured claim that the mystery no longer feels guided. Physical Windows GPU execution and full physical-device visual acceptance remain unverified. Actual native WebGL draws, asset identity and direct desktop mouse/mobile touch raycast through the authored reconstruction board were verified; after the raycast, software compositor screenshots timed out ([direct 3D QA](testing/direct-3d-pointer/README.md)). Runtime GLBs/audio masters and installed design skills are included. Editable character and room authoring files are not embedded in this source snapshot; original Baku source/candidate and optimized delivery archives were located separately, recovered, SHA verified, and all 16 runtime GLBs match the optimized delivery exactly. See [editable art recovery](recovery/art-sources/README.md).

## Submission

The [official rules](https://hackathon.mincoffical.codes/rules) and [entry form](https://hackathon.mincoffical.codes/enter) were checked 30 December: deadline 1 January 2027, 10:29 AM IST. A judge-accessible working URL with genuine Minico remains the major release gap. Current launch is loopback only by design. Static-only hosting is insufficient for live inference; public TLS, access/rate/capacity controls and a tested externally reachable model-backed turn remain required. No deployment, account creation, billing, public push or submission has been performed.

Use the [four-minute spoiler-light walkthrough](HACKATHON-DEMO.md), not a scripted model reply. A referral is optional; neutral/identical answers are valid. Show actual collected evidence, actual live response, compare the same question with additional evidence, preview a supported conclusion and its inline citation. No need to reveal the full answer.

A separate clean checkout recovered from the full 1f08d77 and incremental c5511b6 Git bundles was actually rebuilt with the identical locked dependencies, then played from fresh browsers: all five documentary findings filed/reloaded correctly and a genuine separate Minico question accepted in 14.645 seconds. See [recovery QA](testing/handoff-recovery/README.md). The dependency directory was copied from the already installed verified original, not a fresh network install.

Seventh blind mobile player filed four supported findings with two genuine model turns and a real Mina referral; new issue was accidentally carrying prior witness attachments, not a new notebook navigation blocker. [Playtest 07](design-research/playtests/live-novice-07.md).

Seventh-player follow-up: explicit additive discovery action, one guarded attachment clear preserving typed question and accepted journal, actual mobile 390/320 and trusted-touch replay; four removals→one. Reviewed discovery wording and converted the carton recall to a two-record reasoning gate without revealing its contents. See [attachment QA](testing/attachment-clear/README.md), [discovery review QA](testing/discovery-review-label/README.md) and [carton deduction QA](testing/carton-cross-record/README.md).

Eighth independent player reasoned from three documents before seeing any report, used the optional claim check, saved partial reconstruction and elicited genuine referral. Their unstable exhibit-number observation was fixed using authoritative acquisition order. Actual paired 390/320 register/pager/comparison/reload and full public/protected final reports verified. A new eight-request native cache ABBA confirmed 90 reused prompt tokens but no wall-time speed gain, so native default unchanged.

After the 08:45 cloud reset, complete b1f2d62 backup restored exact Git state, freshly reinstalled pinned dependencies and official model/runtime, 359-test/build repeated, actual restored native question accepted, and new [Linux recovery bootstrap](../tools/recovery/README.md) verified. Ninth desktop software compositor became unresponsive; physical GPU behavior unverified, Still recovered visible interaction. Report now explicitly distinguishes core findings and optional identification.

Controlled actual desktop software-3D intro acceptance fixed: both normal baseline Begin clicks timed out before dispatch; two actual candidates completed intro and Leads/Interview in live 3D, with background motion paused only while reading intro and same assets. See [intro motion QA](testing/intro-motion/README.md). Physical GPU not benchmarked.

The ninth player also reported that interactive props were not immediately obvious. The Desk now explains the real file tray and witness chair above the opening record; the existing notebook navigation remains unchanged. The [regression](testing/desk-shortcut-discovery/README.md) fails the baseline and passes the candidate, but no additional visual/device claim is made. An optional private walkthrough recording was interrupted by a second cloud reset and was not recovered; exact source and full Git history were recovered and revalidated.

When a temporary known-slot autosave fault happens after filing, the report remains closed in this tab and the player can use Retry save to persist the existing command journal; a stale replacement remains blocked. The alternate custody-to-inspection route now explains the remaining independent proof using the already visible maintenance lead, after inspection only. See [save retry](testing/final-report-save-retry/README.md) and [proof gap](testing/shortcut-proof-gap/README.md). Baseline failures, focused/full tests and eight named actual 390px Still browser checks verified; the final retry preserves a single file operation and byte-identical report on reload.

The [Cancel focus](testing/cancel-settlement-focus/README.md) correction retained keyboard control after natural controlled transport failure, visible panel when open and Case file when collapsed. Actual matched baseline/candidate 4 fresh contexts each, preserved other-input focus and explicit Cancel, no accepted interview or model output.

Latest scoped corrections: Passes distinguishes identical words in different record types from genuinely changed wording; pending/old retry never erases a different same-question evidence/stance draft; every actionable board/challenge label has the canonical precise timestamp. See [Passes](testing/pass-wording-status/README.md), [draft](testing/interview-draft-context/README.md), [board](testing/precise-board-labels/README.md). All focused and integrated tests pass, no new real model response claimed. Actual 320/390 Still Board validation final 26/26 (fresh and historical genuine reconstruction replay, no new model).

Final integrity pass: corrupt partial model downloads recover safely on retry; fresh unsupported Arthur location assertions are rejected without altering historical replay; exhausted Sato custody Reply is no longer offered, preserving available modes and next pass. See [download](testing/minico-download-recovery/README.md), [fresh guard](testing/arthur-fresh-location/README.md), [Reply exhaustion](testing/custody-reply-exhaustion/README.md). Full integrated 417 tests, TypeScript and production build pass alongside shell tests. Original editable art remains separately archived; source ZIP contains runtime assets, code, WASM, installed skill sources, docs, test evidence and pinned model installer, not duplicated 1.1GB weights or installed node_modules.

Final actual official Minico smoke verified the pinned install, three real HTTP200 accepted turns across initial and targeted relevance candidate; the last same shown-door question selected the appropriate hold-line after the narrow correction. 417 tests pass; latest code archived with original editable 3D archive copies and complete local Git history separately in the all-in-one handoff.
