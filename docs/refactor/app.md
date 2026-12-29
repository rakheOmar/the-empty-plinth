# App and state ownership

## Decisions

- Replaced App's asynchronous service/operation implementation with a thin component composition. The old 795-line App is about 360 lines; lifecycle work lives in `useGameRuntime`, navigation/focus/scroll in `useNotebookNavigation`, and operation admission and results in `createGameOperations`.
- `useGameState` keeps one synchronously updated reducer snapshot with React-batched rendering. Dispatch returns whether the reducer accepted an event. Every engine operation uses a typed `START_OPERATION`, and results must match its ID. The executor rejects concurrent requests, including synchronous Blood operations submitted in the same event-loop turn. Aborted/unmounted services cannot deliver late results; Minico checks cancellation before commit.
- Retry belongs to a specific failed command, not a toast. Successful commands are cleared, unrelated failures cannot resurrect them, route changes do not remove real retries, and only one manual retry is offered. If the engine recorded a turn but the notebook refresh failed, the error explicitly says not to repeat it.
- Submitted question revisions are tracked. A response clears only the unchanged question for the same witness; new drafts survive even if the user edits then restores the same string. Board drafts clear on Arthur's actual pass change.
- The current notebook is always refreshed from Blood. Report preview displays a freshly requested draft; a filed report is immutable and kept separately. Accepting confidentiality after an earlier filing yields a fresh protected current report; previous filing is accessible only as a distinctly labeled historical record. No stale draft is passed into rule evaluation.
- Split sound, engine, Minico health and graphics into independent effects. Health is advisory and single-flight; cancellation/revision guards prevent a late poll from overwriting an interview outcome. Manifest errors remain fallback-view errors with a retryable 3D control.
- Stage initialization receives the latest full presentation snapshot (not a hardcoded empty desk). Layout updates track actual workbench size with ResizeObserver and old-browser resize/transition fallback. Keyboard navigation uses the shared route shortcut spec. Intro callbacks and rewind confirmation construction have one implementation.
- Removed unused composer input ref, redundant static conditional, unused reducer events, separate cast navigation special case and duplicate local-storage access (sound owns its preference).

## Verification

`bun run test src/test/game-machine.test.ts src/test/game-operations.test.ts`: 12/12 passed. Tests exercise actual operation admission and mocked engine service calls, including duplicate same-turn requests, rejected unavailable/oversized/blank interview commands, pending draft edits and witness changes, manual retry and unrelated errors, already committed turn plus refresh error, cancellation, stale operation ID, pass changes and protected report/archive semantics. The original reducer transition cases remain covered.

Typecheck of the shared checkout during parallel implementation found no errors in these files; remaining failures were in unfinished stage animation types and changing UI component props. Re-run integrated typecheck after all component and stage changes settle. No browser benchmark was performed by this refactor worker.

## Final adversarial corrections

- A pending or failed Arthur action no longer appears as Sato's action when the witness selector changes. Pending display and retry eligibility require the command's witness to match the current witness; the global admission lock still blocks concurrent work. Returning to the original witness preserves one legal retry.
- Any successful mutating Blood command, not just an interview, can be followed by a notebook projection failure. The executor retains only the already-committed action's completion metadata. It blocks new mutations behind a persistent Refresh notebook action; retrying projection never invokes the mutation again. The stale current report is hidden until refresh succeeds. Filed state and confidentiality come from the authoritative engine result, not a potentially stale UI snapshot.
- Integrates the view-owned responsive ReportActions dock, still/live copy and clear Compare/Timeline navigation, without moving domain rules into the views.

Final scoped run: **15/15 tests pass** (includes wrong-witness pending/retry, synchronous search refresh failure followed by repeated refresh attempts without duplicate search, file/accept committed once followed by projection recovery and confidentiality). Integrated TypeScript typecheck exited 0 at 02:00 IST. No browser job started by this worker.
