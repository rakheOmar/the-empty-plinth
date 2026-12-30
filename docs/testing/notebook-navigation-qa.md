# Notebook navigation and keyboard focus verification

**Runtime:** accepted commit `1aaa27cb14e90a4482cb95728283afe5067f90dd`. Browser candidate was built from commit `fd88452` with the exact `Notebook-Focus-After-Commit.patch` (SHA-256: `12fd54eb12b9840b2d0c922ddbd884896acbbd0ac1ca3ae8d9a81314d90ddc44`).

## Reproduction and repair

The baseline changed routes and reopened the notebook on intentional shortcuts, but pressing 2 a second time from a collapsed Evidence view left focus on the document body: route=evidence, collapsed=false, inert=false, focused="". Actual screenshots and state are under baseline/.

A first post-commit layout-effect candidate also failed. Focus-call instrumentation showed the panel was already non-inert, with the correct open layout, but still had computed visibility hidden. The focus attempt left the reopening button active; that button then disappeared and focus fell to body. A later diagnostic manual focus succeeded. The diagnostic is not a passing regression.

The accepted runtime keeps intentional route opening and passive collapse semantics. Focus requests are associated with the expected route and scroll reset token; a React layout effect resets scroll and targets the committed destination. When scene-return leaves the notebook collapsed, focus goes to the visible Case file button. The redundant workbench visibility toggle/transitions were removed on desktop and mobile; transform, opacity, pointer-events, inert, and aria-hidden remain. This avoids reliance on delayed CSS visibility or arbitrary timeouts.

## Actual browser results
- Browser: headless Chromium via Playwright, rendered Still mode, desktop 1365 × 840 and mobile 390 × 844. External requests blocked, Minico health blocked; zero model completion requests.
- 13 named checks passed, six each on desktop/mobile plus mobile expanded layout preservation. Included same/different numeric routes, focused reopened panel, passive HUD collapse retention, collapsed Escape/0 scene return + focus to visible reopen control, direct Case file reopening, normal open Escape, and expanded-sheet navigation/return.
- Every tested route had no page horizontal overflow; open panel had no horizontal overflow. No page errors, external attempts, or journal mutations.
- Additional genuine-referral replay: original accepted journal contained four searches (security, panel, alley, roster) and a June reassure interview revealing the runner. Used the actual current case fingerprint and journal writer, then let the app's real WASM engine replay it. The actual Follow referral button navigated to Leads; activeElement.id was `lead-runner-tip`, visible, and the five journal commands remained unchanged. No model used for the replay.
- Live WebGL became active and the bounded pointer scan recognized a prop tooltip, but software-rendered screenshot capture timed out before the click. Direct 3D raycast click is **inconclusive**, not passed. Final successful static run intentionally skipped WebGL.

Raw screenshots are unedited. The baseline, unsuccessful layout-only candidate, and incomplete 3D trial are preserved. The focus-instrumentation excerpt was transcribed from the actual console tool output (not a separate original log file).

## Files
- `baseline/`: failed fd88452 test, state and screenshots.
- `layout-only/`: first unsuccessful layout-effect candidate.
- `focus-diagnostic/`: diagnostic screenshots, status and console excerpt.
- `live-3d-inconclusive/`: candidate's desktop passes followed by screenshot timeout.
- `static-results/`: actual passing 13-check run, screenshots, and authentic referral target evidence.
- `harness/`: exact Playwright harness, console instrumentation, genuine replay script, and baseline runner.
- `Notebook-Focus-After-Commit.patch`: tested changes.
