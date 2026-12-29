# Local autosave and resume

Status: implemented. Before this change, refresh reset all case progress: `createBloodEngine()` called Blood's start, `useGameState` built the initial reducer state, and only mute used localStorage. The bridge now replays the accepted investigation from the local journal on boot. Verification: 39/39 scoped journal, real-WASM resume, FSM and controller tests passed, including old client policy incompatibility, on the collateral-guard WASM (121367be…) with journal policy version 2. TypeScript passed. Actual browser reload pilot on the latest integrated snapshot is pending.

## Save the accepted investigation, not the rendered notebook

The implementation uses one localStorage slot (`empty-plinth:case-v1`) with authored case ID, case/rules fingerprint (including actual WASM and case data), revision, ordered journal of **accepted mutation commands**, and a restricted optional UI location (route, available witness, collected selected card, introduction step). Do not store a serialized Notebook, arbitrary EngineState, unvalidated report text, model prompt, credentials, pending inference, raw model payload, or pending confirmation.

At the Blood bridge's successful mutation boundary, journal the exact accepted command (including sanitized neutral dialogue only when necessary to reproduce it; formal asks omit redundant model prose when Blood stores the canonical authored line), then checkpoint in one setItem before projecting the next notebook. This saves a committed action even when projection throws. No write for inspections, previews, rejected commands, cancelled generation or partial model responses. A file command is terminal and last; replay its verified result and retain the immutable filed document and privacy promise. Save/reload does not call Minico. This is corruption validation, not tamper-proof anti-cheat; local code and storage are in the player's browser.

## Restore and new case

Read + strictly validate envelope and commands before admitting play. Begin from the authored initial state and replay through Blood in order, reapplying current dialogue sanitation/validation (or version the policy) and recomputing all eligibility/evidence, archive and finality. Never treat localStorage strings as trusted public/private report output. Reject trailing mutations after file and any corrupt/incompatible/incomplete journal, without silently dropping successful prior progress or overwriting the saved slot. On restore failure, gameplay is blocked and the existing save remains untouched until the player explicitly confirms a new case. Restart investigation is available from the open-case Desk; Start new investigation is available on the filed report. Both clear only this game's save, not unrelated origin data or preferences. If local storage is blocked or full, continue in memory and visibly mark autosave unavailable; leave the previous last-good save intact.

Do not persist/restore operation IDs, busy state, retries, pending confirmations or an uncommitted witness model result. Show resume as idle with a validated projection, ensure selected findings/drafts are valid against collected cards, and default to the filed report on a closed case. Privacy note is computed from the actual accepted promise and correction; no private evidence is automatically presented to another witness. Local storage is origin/profile scoped and not encrypted; no external sync or transfer.

The journal is capped at 512 accepted actions and 768 KiB; an exceeded cap preserves the last good checkpoint and marks further progress unsaved. Replay yields every eight commands, only once at boot. Best-effort stale-tab detection compares the expected raw checkpoint before each write, checks readback, and listens for browser storage events; it is not a cross-tab compare-and-swap lock. On a conflict the tab refuses further overwrites and offers an explicitly confirmed reload of the newer save. Do not depend on a page-unload write: domain commits are checkpoints. The debounced optional view location preserves route, intro step, the selected collected exhibit and available witness, and cast selection; it does not persist uncommitted drafts, free text, attached evidence, or pending report selections. An invalid view selection never invalidates the accepted domain checkpoint.

## Verification checklist

- Restore deterministic recovery, door and custody routes, then one case with validated Minico testimony, second pass, accept and decline of June's bargain, final partial/full reports. Compare actual engine state, report, transcript, available findings and exact board; count zero model calls on replay.
- Abort/reload while an interview is pending or rejects, and after a successful mutation with projection failure. First must not appear as recorded, second must be preserved exactly once.
- Corrupt JSON; unknown schema/fingerprint; forged/unavailable commands or hidden card; illegal placement, duplicate/rejected rewind, file then mutation; oversized save. Reject conservatively and do not overwrite. Do not call stored dialogue trusted proof or leak a private correction.
- Quota/security exception, denied storage, second-tab stale revision; previous checkpoint intact, visible failure, no blocking documentary play. Fresh case starts after explicit confirmation and does not inherit prior private evidence.
- Measure replay latency/blocked-main-thread time for ordinary 20–30 actions and oversized histories, including throttled old-device CPU. No fake speed claims. Browser refresh on mobile and desktop is required in addition to unit tests.

## Measured replay and checkpoint CPU

`autosave-measurements.json` records real compiled Blood WASM replays, three samples per size, under Node/Vitest using in-memory storage (not physical browser localStorage latency). The workload is repeated short, accepted neutral witness turns; measurements are not game-wide CPU throughput or exact old-phone estimates.

| Accepted actions | Journal bytes | Checkpoint CPU p50 | Replay median | Replay range |
| ---: | ---: | ---: | ---: | ---: |
| 20 | 3,542 | 0.138 ms | 81.145 ms | 52.407–171.169 ms |
| 100 | 16,503 | 0.082 ms | 238.691 ms | 84.960–348.330 ms |
| 512 | 83,247 | 0.472 ms | 2,745.049 ms | 2,600.933–3,156.368 ms |

Each replay reproduced the exact engine state and made no Minico request. 512 actions stayed under the 768 KiB size limit but reached the explicit action cap. Timing variation (including cold/JIT/system activity) is retained in the raw data. Browser storage and throttled-device constraints are checked separately in the integration pilot.
