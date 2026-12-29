# Untangle decision log
Baseline: recovered UI + four measured runtime optimizations; 40 passing tests, typecheck and build. Backed up in Library before edits.

## Problems (read-only inventory)
- App.tsx:284–428 duplicates operation guard, dispatch, success/failure and engine call sequencing. React stateRef only updates on render; rejected transitions can still call the engine; duplicate actions can start.
- game-machine.ts:182–188,449–470,505–535 ties retry to arbitrary toast; successful operation remains retryable after unrelated failure, navigation wipes failure eligibility. Draft question clears even if edited during pending response. A witness can be changed while pending.
- App.tsx:75,387,422 and blood-engine.ts:250–292 store a report override indefinitely, including stale draft after confidentiality. Blood preview independently ignores requested selected findings.
- App.tsx:658–669,731–743 claims rewind resets speculative placements but reducer preserves draftBoard; CompareView.tsx:34–44 always compares Arthur but action targets selected witness (103–112).
- App.tsx:101–180 independently initializes sound, stage, model polling and engine. Stage readiness fails to replay latest route/board; layout sync relies on resize and fixed delay.
- App.tsx:252–276,576–585 duplicate intro navigation, focus, audio; input ref never read, forcedStatic always static; unused SYNC_NOTEBOOK/ANNOUNCE events.
- lead-gates.ts groups/labels/gate/bypass/tip separate keyed maps; EvidenceView.tsx receipts/stamps plus CARD_CHARACTER/TIMELINE_HINTS scatter metadata per card. Cast and witness names repeated. Slot presentation replicated across Board/Interview/Compare.
- minico-client.ts:229–251 duplicates 18:44 consistency in Blood, retries string-match engine failures including unrelated invalid values; domain heuristics embedded in transport; HTTP 200 HTML masquerades as health, unknown network status incorrectly classified. App poll overlaps/overwrites status.
- stage.ts:495–499,793–800 starts constant animation clips as continuous work (seven verified static GLB models); ownership and lifecycle audit continues.
- package.json declared four direct dependencies with no references in any application import, stylesheet, or build config (Geist, lucide-react, clsx, tailwind-merge). Remove unused direct requirements; cn owns class merging and fonts/icons already use Inter/Newsreader/Phosphor. Preserve any transitive lockfile requirements.
- README documented npm despite the established Bun workflow; distinguish source masters from runtime assets and explain production deployment and Blood artifacts.

## Fixes and ownership (implemented)
- [Session state, commands, lifecycle](app.md): one synchronous admission boundary, typed operation IDs, command-bound retry, cancellation, draft versioning, report/archive distinction, and refresh-only recovery for committed mutations.
- [Blood engine/read model](engine.md): Blood owns eligibility and filing state; scoped preview, structured error and dialogue contracts, projected reads maintained and remeasured.
- [Minico and sound services](services.md): transport, typed errors, deadline/cancellation and case dialogue policy; verified health response, strict model shape validation, shared mute persistence.
- [Rendering](stage.md): atomic desired presentation, resource and mixer ownership, render-mode handling, no repeated work for identical snapshots, constant clips posed once, offscreen culling and retry retained.
- [UI and motion](ui.md): navigation, slots, lead and evidence metadata, split composer, responsive action placement, purposeful motion and reduced motion, accurate Still/live copy.
- [Test and comment audit](test-review.md): retain meaningful tests, strengthen false-positive assertions, preserve external rationale, remove redundant comments on touched code.

The per-area documents list intentionally retained compatibility contracts and risk-sensitive deferrals. This is a structural refactor with targeted bug fixes, not a rewrite of story content or a claim of zero possible technical debt.
