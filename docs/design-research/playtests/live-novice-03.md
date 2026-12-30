# The Empty Plinth — blind witness-first playtest

Build: fd2470b (as identified by the coordinator). Fresh local browser context, Still render mode, 1365 × 840 pixels; visible UI, rendered body text and ARIA only. No source, hidden case truth, previous QA, solution notes, or model internals consulted. Four actual Send actions; the displayed answers below are verbatim. The first three were labeled **Recorded statement**, the fourth **Mina Sato · Dialogue**. These labels indicate what the player saw, not the underlying model execution mechanism.

## Player route

After reading all three introduction cards, I chose **Talk to Arthur** instead of searching leads. I then switched to Mina, asked my own question about the reel, and followed her pointer to the clerk. I selected the suggested follow-up because it made sense after the reply. Clicking it populated the editable question and attached the running order, rather than sending automatically.

| # | Witness | Exact question | Exact displayed reply |
|---|---|---|---|
| 1 | Arthur Bell | Walk me through your evening shift. What happened around the time capsule before the hall closed? | I stayed at the desk from six until eight. That's what I signed. |
| 2 | Mina Sato | Why did you want Edna Reyes’s sealed reel to wait until after the press left? What do you know about the capsule? | The clerk owns the running order. I can't speak for what the donor meant. |
| 3 | Mina Sato | Who keeps the official custody papers for this opening? | The clerk has the official custody copy. Ask to see the ceremony packet. |
| 4 | Mina Sato | The crate window shows TC-1976 and the same intact tie S-441 as the record you acknowledged at 07:42. Why did you say the capsule was missing when we can find it there? What did you know at 07:42? | Because the crate still holds it; I only saw the window. |

Question 3 attached Clerk's running order. Question 4 attached Crate #11 inspection and Single-item custody acknowledgment; it was independently composed, not a suggested draft. The fourth question contains my own unverified premise that Mina had said the capsule was missing; her dialogue did not clarify that premise or answer the signature-time question directly. Witness text was distinguished from verified evidence in the UI.

## Discovery and comparison

1. The third statement opened a visible **Follow referral** button: “Request the clerk’s single-item custody copy.”
2. Clicking it took me to Leads, now with four open leads instead of three. The custody lead was explicitly tagged **Tip from Sato**.
3. Searching that lead found the Single-item custody acknowledgment: “Kowalski's 17:40 transfer of TC-1976 to Crate #11 under tie S-441. Sato signed acknowledgment at 07:42. Clerk retains this copy.”
4. That discovery exposed a new **Inspect the matching Annex crate** lead, which found Crate #11 inspection: “The window shows brass accession TC-1976. Security tie S-441 is intact. You did not open the crate.”
5. I initially clicked top-level **Compare**, expecting to compare evidence. Instead it was Pass comparison for witness reconstructions (not yet recorded). I then opened Evidence → Compare exhibits → selected the custody acknowledgment. The cards placed the intact tie, capsule accession and signature data side by side. I drew the link myself; there was no automatic highlighting or conclusion.
6. I opened **Ask witness about this** from the crate exhibit and returned to Mina. It attached the crate and retained the previous running-order attachment, without filling a question. I detached the old order, attached the custody copy, and typed Question 4. The fourth reply was brief and contextual, labeled Dialogue.

The witness referral changed the case state in a way I could see and follow. This was the strongest detective-game loop: the testimony led me to a specific document, that document led me to the crate, and comparison of records gave me a new confrontation question. The stand-alone Search buttons are more checklist-like. Broad questions one and two felt evasive; their answers did not directly address the specific capsule/reel questions, although the second offered a useful pointer.

## Report result (preview only; not filed)

Initially Public report had no findings ready, despite collecting the matching crate inspection and custody acknowledgment. I collected Maintenance carbon #47 by following the leak to the work-order board; it established the 17:40 transfer before Arthur’s shift. The report then offered exactly one available finding. I selected it and clicked Preview:

> Locate the capsule · physically verified
> TC-1976 recovered with its custody tie intact. The 17:40 leak transfer preceded Arthur's shift.

The preview was visibly labeled **Draft — not filed**. The report showed 1 of 1 available findings selected, 4 unavailable; File & close became available. I did not file, because I had not investigated the other findings.

## Timing and diagnostics

The preserved screenshot file modification times span approximately 3 minutes (opening.png to partial-preview.png: 179.79 seconds); this is a screenshot interval, not exact end-to-end startup time. The first response was observed complete after an explicit 12-second wait. The second was still Thinking after 12 seconds and completed by the following 7-second wait/observation. The third and fourth were each observed complete after separate 18-second waits; exact inference completion times were not instrumented. Tool-call overhead and scheduling mean these are observation windows, not measured model latencies.

The browser driver recorded zero console warnings/errors (events returned []). At the end I quit, then interrupted the launch tty when it did not immediately return; command session exited. No further browser/model actions were taken.

## UX feedback and screenshot verification

- The suggested question flow felt like a draft, not an automatic interview action. In mina-draft.png the question textbox and running-order attachment are populated, and the gold Send control remains available.
- Top-level **Compare** should be labeled something like **Compare passes** or **Passes** to distinguish it from record comparison (compare-empty.png vs records-side-by-side.png).
- The actual comparison itself is meaningful. At this viewport the narrow cards break “acknowledgment” with its final letter on a separate line and lower content extends below the fold (records-side-by-side.png). The full texts were present in the rendered body/ARIA. Expanding the notebook in compare mode could help.
- A stale “Working” string appeared in body.innerText even while Minico was ready; it was not a separate ARIA node and was **not visibly present** in inspected screenshots. The “Question prepared. Review or edit the draft before sending.” string persisted in rendered body/ARIA text after Send and even in other views; I did **not** visually see it in mina-draft.png, mina-referral.png, mina-dialogue.png, partial-preview.png, arthur.png, referral-record.png, records-side-by-side.png, custody-copy.png or compare-empty.png. These are possible hidden/accessibility-text issues, not proven visual defects. The visible top-right status says Minico ready, and witness screenshots show New response · View.
- Screenshots mina-referral.png and mina-dialogue.png capture the response notification, but the latest response extends below the visible notebook scroll area. The exact latest response and referral button were verified in rendered body/ARIA, and referral-record.png visually shows “Tip from Sato.” Do not treat the screenshot crop as containing text that is below the fold.
- All four replies and resulting evidence state were observed in the running game. No dialogue has been invented, and I did not complete the unrevealed rest of the case.

## Evidence files

The archive contains the 14 untouched browser screenshots; no composite or reconstructed screenshots have been substituted.

- opening.png, desk.png, arthur.png — opening and witness-first selection.
- mina-draft.png, mina-referral.png, referral-record.png — draft, response notification and witness-driven lead.
- custody-copy.png, crate.png — actual evidence discoveries.
- compare-empty.png, exhibit-compare.png, records-side-by-side.png — distinct comparison flows.
- mina-dialogue.png — response notification after the self-authored evidence question.
- report.png, partial-preview.png — before eligible finding and the actual preview, not filed.
