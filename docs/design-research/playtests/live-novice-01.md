# The Empty Plinth — blind novice live playtest

**Run:** 29 Dec 2026, approximately 21:27–21:32 UTC.  
**Environment:** fresh game session, real official Minico GGUF via live Vite preview proxy; UI showed “Minico ready.” Chromium, 1440 × 960; still rendering. No case data, source, solution or model output outside the rendered game was inspected. Six genuine model requests; no mocked responses.

## Experience

I understood the premise, found the detective’s desk, and was offered reasonable starting actions. I chose to talk to Arthur before investigating, then followed the available side-door leads. After collecting records, the interview offered specific evidence-backed follow-ups. I was eventually able to record Arthur’s version of events, collect relevant records, challenge one board position and see a revised placement. This is an actual investigation loop I could discover without instructions from the developers.

### Recorded live requests

| # | Player action | Observed result | Elapsed |
|---|---|---|---:|
| 1 | Suggested “Tell me about your shift.” | Dialogue: “I worked the front desk from 18:00 to 20:00.” Recorded statement: “I shouldn't have signed that I stayed at the desk. That's all I can correct right now.” Unexpected admission without any challenge. | Not reliably measured |
| 2 | Typed “What happened?” | “I didn't sign that I stayed at the desk.” Contradicts the previous recorded statement. | 10.884 s |
| 3 | Suggested “How do the west door entries fit your signed duty sheet?” with records attached | Dialogue: “I don't know what's behind the coat rack.” Recorded statement: “Tom left a carton for this morning. Look behind the lobby coat rack.” Contradictory and does not answer the question; does supply a visible lead. | 16.751 s |
| 4 | Suggested “Can you account for the badge entries at 18:42 and 18:46?” | “Badge #04 left at 18:42 and 18:46, but I didn't sign that I stayed at the desk.” The displayed log explicitly says OUT at 18:42, IN at 18:46. | 22.852 s |
| 5 | Board → Ask Arthur | All Arthur cells “desk,” carton cells “Unknown,” operator cells “inactive”; marked “On record (not verified).” | Approx. 18+ s, split observation |
| 6 | Board → attach the two related records → Confront Arthur | 18:44:30 Operator changes inactive → another person. 18:46 Operator also changes to another person, contrary to the collected log's override interval ending 18:45:01. Footer switches to “Your attached records do not establish a contradiction here,” which feels like rejection despite the targeted change. | 21.186 s |

## Prioritized friction and acceptance checks

### P0 — witness dialogue must form a coherent usable story
- An ordinary opening question should not cause an unexplained retraction of a signed statement.
- A vague beginner question should yield a locally coherent, relevant answer or a sensible question back, not reverse the witness's immediately previous position.
- Spoken dialogue and recorded statement from the **same action** must make sense together. An actionable tip should not be paired with a denial of knowing it or given in place of answering an unrelated direct question.
- Explicit times/directions in named attached records should remain accurately distinguishable: a question about the displayed OUT/IN log must not turn both entries into departures.
- **Acceptance:** a fresh beginner can use the first suggested question, ask “What happened?”, obtain and attach evidence, use a suggested record-focused follow-up and identify an understandable claim to verify. No contradictions created just by contradictory rendering of one model turn; if a witness deliberately lies or revises, the game should make that an intelligible, investigable story event rather than unexplained response inconsistency.

### P0 — evidence challenge must be visibly consequential and narrowly scoped
- The board finally makes sense as a recorded hypothesis/witness account rather than proof. However, a successful challenge silently updates both the selected position and an unrelated position. Afterward the message looks like a failed contradiction check.
- **Acceptance:** capture the selected position before/after a challenge. Correcting the selected cell should visibly state the change, its basis and what to do next. Unrelated positions must stay unchanged unless separately explained and supported. If the attached evidence no longer contradicts the *updated* position, say it was resolved rather than saying the submitted evidence did not establish a contradiction.

### P1 — onboarding and lead feedback need continuity
- The desk's new “Choose a lead to examine or ask a witness for their account. Check what you hear against the records.” is a genuine improvement.
- Suggested questions before first evidence are less leading. Evidence-specific follow-ups with named attachments later are useful. Between the initial answer and obtaining evidence, however, suggestions disappear; beginner must invent next question or switch tabs.
- Lead counts and “Completed searches are filed in Evidence” make status clearer. “Verify the log, then inspect the recessed switch” is more honest about the quiz gate. But a single found record appears title-only, unlike the expandable group of three, so it is possible to collect evidence without reading its contents.
- **Acceptance:** after first dialogue, provide a contextual follow-up or direct “check this against the records” action; after each record discovery, the beginner can read or expand its full summary without losing lead context. Keep the named evidence attachments visible. Don’t imply a physical inspection when the immediate interaction is a reading check.

### P2 — layout and response feedback
- Still mode was responsive in this test, and the working/loading indicator was present. Actual requests took around 11–23 seconds when measured; responsiveness matters, but relevance and coherence matter more.
- The board screenshot after challenge shows the related exhibits list partly obscured by the sticky footer; ensure the full evidence list can be read and selected without confusion.
- The archive still depicts an empty chair although the witness is seated in the story; the “Archive still, not a live witness” text disambiguates, but visual disconnect is noticeable.
- **Acceptance:** display meaningful waiting feedback on model actions; show challenge result and all attached evidence in a narrow panel; preserve existing labels distinguishing testimony and proof.

## Screenshot map

| Filename | Visible stage |
|---|---|
| 01-start.png | Fresh intro, Minico ready |
| 02-desk.png | Desk briefing, new investigation guidance |
| 03-arthur.png | Evidence-aware opening prompts |
| 04-shift-response.png | First answer and unexpected recorded correction |
| 05-what-happened.png | Vague question and contradictory answer |
| 06-side-door.png | Collapsed found records and lead counts |
| 07-records.png | Expanded three records incl. exact badge log |
| 08-attached.png | Evidence-specific suggested follow-ups |
| 09-challenge.png | Coat-rack response/recorded statement contradiction |
| 10-badge.png | Incorrect direction of badge events |
| 11-board.png | Board hypothesis framing and definition of Operator |
| 12-ask-board.png | Actual model board placement pending |
| 13-board-result.png | Witness placement record, direct evidence guidance |
| 14-switch.png | Completed log verification/switch inspection |
| 15-footage.png | Exterior footage discovered |
| 16-board-challenge.png | Related exhibit picker, 0/2 attached |
| 17-challenge-ready.png | 2/2 attached, challenge supported |
| 18-confront-result.png | Revised operator positions; ambiguous footer |
| 19-compare.png | Pass comparison and rewind explanation |

## Verdict

The revised UI's documentary investigation loop worked naturally for this blind novice. The clearest victory is the Board → Check leads → attach related records → Confront Arthur sequence. The largest remaining blocker is not lack of narrative clues but whether the real witness and board results respect the same story and explicitly communicate what changed. This is a live model test of a partial investigation, not proof that the full mystery can be solved.

## Follow-up implementation log

- `0a27b59`: validated case closure, direct collected evidence attachments, timeline↔evidence navigation, protected corrections cannot be shown publicly.
- `fe55c4d`: direct open-leads action after a first statement without available record-driven prompts. No extra inference or hidden information.
- `57b9520`: canonical formal ASK speech in Blood, exact generated neutral speech retained; native and WASM tests verify the authored line is the only answer in subsequent context. Live verification pending.
- Screenshot/run archive SHA256: `83dbc21b9acb721f573a109c7ee299464e57ccb67f563fb1df6c4f5bf96d05b2`. Screenshots are actual captured gameplay, not mockups.
