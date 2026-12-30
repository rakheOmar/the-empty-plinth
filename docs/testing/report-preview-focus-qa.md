# Report preview focus: actual browser verification

**Verified runtime:** `d58f3e29b56c9a9e728e0ee19e75c22098c08a86`.

Independent novice mobile playtest #4 reported that a successful Preview generated a draft but left the notebook scrolled around selected findings. Expanding the sheet did not expose the draft. Original baseline screenshots `observed-baseline/15-report-preview.png` and `16-expanded-report.png` record that observed session. They are not a re-run of the later candidate's test.

The accepted patch keeps draft validation and report proof unchanged. After the React commit, a distinct valid draft with body content focuses the preview heading and resets the visible notebook's scroll position directly. Existing drafts on re-entry, unrelated state changes, hidden/inert panels, stale or invalid drafts, failure and filed archives are not focus targets. No timer or smooth scrolling is used.

## Fresh actual browser test

Headless Chromium, Still mode, reduced-motion preference; mobile 390×844 and desktop 1365×840 in separate fresh contexts. External requests and Minico blocked. No model calls, fake answers, or seeded journal.

Real actions: maintenance search → Annex (dry red-tagged crate) → Annex A-1 #11 (red tag, 8.4 kg) → press → clerk (reporter's bulletin copy). These five UI searches unlocked the recovery and custody findings through real WASM. Both findings were selected, the unavailable section opened, and notebook scrolled to its bottom. Preview produced a valid two-finding draft. Then a HUD toggle, changed selection, second Preview, and route exit/re-entry verified focus discipline. Finally, the test deliberately filed only recovery in its private disposable browser context, then reloaded that official report. No real-world filing or user save affected.

| Observation | Mobile | Desktop |
| --- | ---: | ---: |
| Before first Preview: notebook scrollTop | 323px | 155px |
| After first Preview: scrollTop | 0px | 0px |
| Heading visible and actually focused | yes | yes |
| HUD toggle preserves scrollTop | 662px → 662px | 494px → 494px |
| Second Preview after selection change | focused, 0px | focused, 0px |
| Return to existing draft | normal panel focus | normal panel focus |
| Filed and restored report | no preview focus target | no preview focus target |
| Page overflow | 0px | 0px |

**12/12 named browser checks passed** (6 per viewport). Zero completion requests, external attempts, or page errors. Two intentionally blocked Minico health probes per viewport. Journal commands were unchanged by previews, HUD, selection, or navigation; each final journal contains the five actual searches and the one intentional recovery filing. Scoped record-views tests and typecheck passed before browser execution.

## Artifacts

- `results/`: raw candidate screenshots before and after preview on each viewport, exact browser results, individual data, build/preview logs and source/engine/case snapshot.
- `observed-baseline/`: two raw independent novice screenshots showing the prior problem.
- `harness/`: exact archive/build/preview runner and Playwright script.
- `Report-Preview-Focus.patch`: source patch and targeted regression.
- All PNGs are original browser captures, not staged composites.

**Source identity:** WASM SHA-256 `bfc13074048d68d4ef61463b92e6b5fcaa67924a50f0683094ae718ced8357a9`; authored case SHA-256 `61022366b263056bfabc7c53750fc2222518d945786b0ad23a5443771f1f5c32`; patch SHA-256 `a20ced3c060689be310dcca5b727b203c2d257f0115f75adc18bba2d74cbed0e`.
