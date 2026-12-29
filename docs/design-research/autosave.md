# Local autosave and resume plan

Status: design approved; implement after verified terminal filing. Refresh currently resets all case progress: `createBloodEngine()` calls Blood's start, `useGameState` builds the initial reducer state, and only mute uses localStorage. This is a real player-trust risk, not a measured performance claim.

## Save the accepted investigation, not the rendered notebook

Use a single versioned localStorage slot with authored case ID, case/rules fingerprint (including actual WASM and case data), revision, ordered journal of **accepted mutation commands**, and a restricted optional UI location (route, available witness, collected selected card, introduction step). Do not store a serialized Notebook, arbitrary EngineState, unvalidated report text, model prompt, credentials, pending inference, raw model payload, or pending confirmation.

At the Blood bridge's successful mutation boundary, journal the exact accepted command (including sanitized final testimony only when necessary to reproduce it), then atomically checkpoint in one setItem before projecting the next notebook. This saves a committed action even when projection throws. No write for inspections, previews, rejected commands, cancelled generation or partial model responses. A file command is terminal and last; replay its verified result and retain the immutable filed document and privacy promise. Save/reload does not call Minico. This is corruption validation, not tamper-proof anti-cheat; local code and storage are in the player's browser.

## Restore and new case

Read + strictly validate envelope and commands before admitting play. Begin from the authored initial state and replay through Blood in order, reapplying current dialogue sanitation/validation (or version the policy) and recomputing all eligibility/evidence, archive and finality. Never treat localStorage strings as trusted public/private report output. Reject trailing mutations after file and any corrupt/incompatible/incomplete journal, without silently dropping successful prior progress or overwriting the saved slot. Display a clear recover/new-case choice if restore fails; explicit New investigation confirmation clears only this game's save, not unrelated origin data or preferences. If local storage is blocked or full, continue in memory and visibly mark autosave unavailable; leave the previous last-good save intact.

Do not persist/restore operation IDs, busy state, retries, pending confirmations or an uncommitted witness model result. Show resume as idle with a validated projection, ensure selected findings/drafts are valid against collected cards, and default to the filed report on a closed case. Privacy note is computed from the actual accepted promise and correction; no private evidence is automatically presented to another witness. Local storage is origin/profile scoped and not encrypted; no external sync or transfer.

Cap bytes/action count to avoid runaway storage and replay on old phones; yield the replay in bounded chunks if necessary, only once at boot. Guard concurrent tabs by checking save revision before overwrite (warn and let player choose/reload rather than silently overwriting another active case). Do not depend on a page-unload write: domain commits are checkpoints. Preserve UI route/draft only if cheap and unambiguous.

## Tests before claiming complete

- Restore deterministic recovery, door and custody routes, then one case with validated Minico testimony, second pass, accept and decline of June's bargain, final partial/full reports. Compare actual engine state, report, transcript, available findings and exact board; count zero model calls on replay.
- Abort/reload while an interview is pending or rejects, and after a successful mutation with projection failure. First must not appear as recorded, second must be preserved exactly once.
- Corrupt JSON; unknown schema/fingerprint; forged/unavailable commands or hidden card; illegal placement, duplicate/rejected rewind, file then mutation; oversized save. Reject conservatively and do not overwrite. Do not call stored dialogue trusted proof or leak a private correction.
- Quota/security exception, denied storage, second-tab stale revision; previous checkpoint intact, visible failure, no blocking documentary play. Fresh case starts after explicit confirmation and does not inherit prior private evidence.
- Measure replay latency/blocked-main-thread time for ordinary 20–30 actions and oversized histories, including throttled old-device CPU. No fake speed claims. Browser refresh on mobile and desktop is required in addition to unit tests.
