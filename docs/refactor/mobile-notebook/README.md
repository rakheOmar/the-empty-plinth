# Mobile notebook usability — actual paired verification

**Accepted source:** control `12c6e6c`, candidate `5a12a43`; committed source changes gate `f6fb245`, composer `31c85e4`, and nav `5a12a43`. Exact composer/nav patches included. Root integrated 45 scoped tests passing and TypeScript before browser QA. This is usability verification, not a speedup or Minico quality benchmark.

## Actual Chromium result

6/6 matched functional runs using fresh real Blood engine starting state, same long editable question, same two actually collected starting exhibits (Accession card and Shelf B-2), explicit Still, reduced motion, 1× DPR. Completion HTTP request was deliberately held locally to reproduce waiting plus cancellation, **not a real Minico generation**. Only one completion attempt per run; six total held requests, no committed interview/journal event.

| Viewport | State | Notebook body height before → after | Fixed composer incl. pending control before → after | Question field before → after |
|---|---|---:|---:|---:|
|390×844|draft|232 → 238px|173 → 167px|246×44 → 246×44px|
|390×844|pending|181 → 190px|224 → 215px|246×44 → 246×44px|
|390×844|expanded pending|398 → 407px|224 → 215px|246×44 → 246×44px|
|320×568|draft|152 → 158px|173 → 167px|182×44 → 182×44px|
|320×568|pending|101 → 110px|224 → 215px|182×44 → 182×44px|
|320×568|expanded pending|122 → 131px|224 → 215px|182×44 → 182×44px|
|1365×840|draft|445 → 445px|154 → 154px|244.19×36 → 244.19×38px|
|1365×840|pending|394 → 394px|205 → 205px|244.19×36 → 244.19×38px|

The input was genuinely single-line on control. Native candidate textarea displays two visible text lines at 19px mobile line height, 44px client height, 2px top/bottom padding; longer question internally scrolls (390:118px scrollHeight, 320:175px). Desktop native 16.25px line height, 38px client height, 85px scrollHeight; fixed composer and body unchanged. Screenshots show actual preceding and pending states. The shortest viewport is still constrained; Expand remains available and no automatic sheet shift is introduced. No physical phone keyboard or safe-area notch/Safari device claim; these are Chromium responsive/mobile emulation.

Mobile interaction targets (question, Send, mode, stance, exhibit picker, each detach chip, Cancel) all ≥44px height and width. Before and after all actual tested open states have zero horizontal page/panel overflow; all nine route controls remain reachable. Both versions preserved focusable navigation and collapsed notebook inert behavior. No renderer/model changes. All six runs have zero page errors; the expected aborts from the intentionally held cancellation and context teardown are preserved in raw data.

## Rail evidence

| Viewport | Actual candidate start / midpoint / end | Cue before / after |
|---|---|---|
|390×844|0 / 166 / 332px; 704px scrollWidth, 372px clientWidth|none/right; left/right; left/none|
|320×568|0 / 201 / 402px; 704px scrollWidth, 302px clientWidth|none/right; left/right; left/none|
|1365×840|0px; 380px scrollWidth = 380px clientWidth|none/none (no overflow description)|

Control had same real scroll availability but no foreground chevrons or overflow description. Candidate active Interview tab remains fully visible after route navigation; first/last focus reached, rail auto-aligned. Actual scroll events update edge cues; immediate snapshot directly after a programmatic focus may precede passive scroll delivery (390 focusDesk snapshot), while settled start/mid/end states match real overflow. No additional continuous work; cues do not grab pointer/focus and are hidden from assistive tech with separate nav description when needed.

## Input and cancellation

Each candidate run: actual native Shift+Enter inserts newline without a request; synthetic DOM composing Enter does not send; ordinary Enter starts exactly one held completion; pending Enter does not start another; visible Cancel remains available, aborts held transport, preserves exact draft and empty Blood journal, Send enabled after cancellation. This exercises browser keyboard events, **not a native OS IME session**. Existing byte maximum behavior remains covered by scoped unit tests. Baseline also one held completion, cancel, draft preserved.

## Initial adverse run (kept, not performance comparison)

First browser attempt used 9s dev-server DOMContentLoaded budget. Both 390px arms timed out blank page during dev dependency optimization; 320px control did reach pending/expanded and cancellation, then the driver selector matched both the visible toast and legitimate aria-live text. Stopped that run and kept its screenshots/results under `initial-9s-attempt/`. The final matched six runs use 22s opening deadline on both arms and the precise visible toast selector. No startup timing claim; no model inference.

Raw `results.json`, browser harness `paired.cjs` + `run.sh`, exact source patches, all actual PNGs (including adverse initial runs). Representative user screenshots: `control-390x844-pending.png`, `candidate-390x844-pending.png`, `candidate-390x844-rail-start.png`, `candidate-390x844-rail-mid.png`, `candidate-390x844-rail-end.png`, corresponding 320 and desktop pairs.
