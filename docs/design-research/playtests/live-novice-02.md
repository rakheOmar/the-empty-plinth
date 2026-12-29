# Blind novice playtest 02 — The Empty Plinth

**Build:** cf6d4cb (as supplied by the coordinator, prebuilt)
**Environment:** desktop-sized browser (1365×840) in Still mode; fresh browser context, live Minico runtime.
**Method:** No story files, source code, tests, previous playtests or other player findings were inspected. All actions and observations came from rendered UI, accessible page text and screenshots. This is one genuine novice run, not a test script with a known solution.

## Outcome

I filed **all 5 available findings** and the game displayed **“Report filed. Case closed.”** and **“5 findings filed.”** No warning/error or page-error events were captured. I felt confident in all five claims, with the motive appropriately qualified as supported rather than proven. The browser and model launch were stopped after filing.

## Playthrough timeline

- Opening: read three intro cards and the case briefing; chose the Side door lead rather than immediately questioning Arthur.
- Collected alarm/roster, west door and duty records. Selected a suggested question, then asked my own follow-up.
- Verified the override interval, searched synchronized exterior footage, traced the carton and inspected the setup records. June unlocked through collecting the cuff/key evidence. Questioned Arthur again and June with the records I had found.
- Inspected the report: two findings were already available. Followed the leak work order, compared crates using the accession card and physically verified the capsule's identity and intact tie.
- Followed the press/custody lead, obtained the single-item acknowledgment, matched the running order to the archive transcript and requested the sponsorship letter. No open leads remained.
- Questioned Mina with just the custody acknowledgment and bulletin attached. Selected all five independently supported findings, previewed the report, confirmed filing and saw successful closure.
- Approximately five minutes between the opening and final captured screenshots, excluding startup.

## Actual interview requests and displayed replies

All five requests were sent through the UI. I did not inspect model/backend internals, so the transcript labels below are the observable distinction between generated-looking dialogue and a recorded statement; I cannot independently attribute the latter to a specific mechanism.

| # | Witness / question | Actual displayed reply | Record label |
|---|---|---|---|
| 1 | Arthur: “How do the west door entries fit your signed duty sheet?” (suggested) | “The log shows a door propped from 18:44 to 18:45, but it doesn't name who used it.” | Dialogue |
| 2 | Arthur: “Did you personally use badge 04 or leave the front desk at any point that evening?” (free text) | “I don't know if I used it that evening.” | Dialogue |
| 3 | Arthur: “These camera records cover the same interval. How does your account fit them?” (suggested) | “Tom left a carton for this morning. Look behind the lobby coat rack.” | Recorded statement |
| 4 | June: “How does the setup runner’s account fit the panel record?” (suggested) | “Ask the person who brought the last apron rack down the corridor. Check when they delivered it.” | Recorded statement |
| 5 | Mina: “What explains the difference between the custody acknowledgment and the bulletin?” (suggested) | “statement: The acknowledgment records the transfer; the bulletin is a separate draft and does not explain its timing.” | Dialogue |

The first two Arthur questions used the west door log and duty sheet. The third also included both camera records; the carton had already been found but was **not** attached. June's request included the setup runner's account itself, plus the earlier accumulated records. I removed previous attachments before asking Mina, showing only custody acknowledgment and bulletin. Quoted replies are what the game actually displayed, not proposed rewrites.

Observed waiting times were approximate: the first reply returned in under ~12 seconds; the next three took roughly 15–25 seconds each; Mina took roughly 25–35 seconds. I could browse other notebook views while waiting but could not reliably act on leads until the request finished.

## Filed findings (verbatim UI)

1. **Locate the capsule — physically verified:** TC-1976 recovered with its custody tie intact. The 17:40 leak transfer preceded Arthur's shift.
2. **Side-door incident — documented:** Arthur left his desk and took in a coffee urn. Another person held the override. The desk sheet was inaccurate.
3. **Identify panel operator — corroborated:** June Bell operated the panel while Arthur was outside.
4. **Custody record — documented:** Sato acknowledged custody at 07:42, then sent a bulletin blaming Arthur's shift.
5. **Delay motive — corroborated:** The donor objected to the unedited reel, and the sponsorship terms support a financial motive for delaying it.

All were selected and published. The outcome explicitly stated that financial motive was evidence-supported, not a proven funding ultimatum.

## Novice UX verdict

**What worked:** Intro gave me an understandable task. Leads showed concrete next steps; “Review collected records” brought the exact relevant exhibits inline, making the multi-record crate comparison especially readable. Limits of proof prevented hasty conclusions. The physical recovery versus the unrelated side-door discrepancy was a satisfying distinction. Filing clearly confirmed what was selected, gave a permanent-case warning, and recorded closure.

**Biggest friction:** The path to a fully supported solution was largely Search → evidence → Verify multiple choice → repeat. All five findings unlocked through that formal evidence trail without needing useful witness testimony. Thus it felt like a guided reading-comprehension exercise rather than a dialogue-led detective thriller. The game presents canonical findings as selectable report text once unlocked; that consistency protects against speculation, but the player does not need to formulate an independent argument. I did not use the Board reconstruction, Compare or a second pass to solve or file.

**Interview/UI details:**

- Clicking suggested questions immediately submits (and automatically adds listed exhibits), rather than pre-filling a draft for review. A surprise on the first click.
- Attached exhibits persisted across turns and witness changes; the suggested questions added to the pile. I manually removed the five old attachments before questioning Mina.
- After the second Arthur response, the newest response was below the notebook's visible fold. The screenshot shows the first response and “2 entries”; the UI did not scroll to the latest answer in that observed state.
- Arthur's recorded carton tip was redundant to my already-completed lead, though the carton evidence had not been presented to him. June's runner tip explicitly pointed to a runner account already attached. The replies were plausible evasions but not satisfying answers to the presented contradictions. Mina's answer had a literal “statement:” prefix.
- A ghosted/crossfaded visual appeared in the initial June screenshot when transitioning views. A subsequent stable screenshot after ~1.1 seconds did not show that persistent ghosting; treat it as transient, not a confirmed rendering bug.
- During longer requests navigation remained available, but some search/verification and board controls were disabled. The visible cancellation control and status was clear.

## Screenshot index

All screenshots are actual captures, unedited.

| File | What was captured |
|---|---|
| 01-opening.png | Actual intro, step one |
| 02-desk.png | Case briefing and initial choices |
| 03-evidence.png | Alarm/roster exhibit |
| 04-arthur-second.png | Two Arthur records, visible scroll positioning on the first |
| 05-board.png | Board while a witness response was in progress |
| 06-report-initial.png | Two findings already available |
| 07-june-answer.png | First June response, captured around a view transition |
| 08-mina-answer.png | Mina's actual reply |
| 09-june-stable.png | Stable June interview view after waiting |
| 10-report-preview.png | All five findings selected and previewed |
| 11-filed.png | Filing confirmation dialog (not yet filed) |
| 12-case-closed.png | Actual successful final closure |

**Bottom line:** The case was completely solvable and had a coherent, fair evidence chain. The most important product improvement from this blind run is to make the witness exchanges and meaningful contradictions necessary and rewarding, rather than let the formal record checks do almost all of the detective work.
