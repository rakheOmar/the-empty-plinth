# Follow-up proposal, not implemented or measured

The single authored `seal` exhibit presently reads “The window shows brass accession TC-1976. Security tie S-441 is intact. You did not open the crate.” In witness prompts, an unqualified second-person pronoun can be understood as Sato instead of Mara. The actual novice reply and fresh baseline both conflated the inspection with the witness or earlier custody acknowledgment; the longer attribution note was tested and rejected for poor response relevance.

Use explicit third-person source wording rather than another prompt directive or a broad output filter:

> Mara observed brass accession TC-1976 through the inspection window. Security tie S-441 is intact. Mara did not open the crate.

This preserves the exact existing evidence (same accession, same intact tie, same non-opening), clarifies the actor already in the authored story, adds no new clue, and keeps the distinction between Mara's later visual inspection and Sato's 07:42 signed acknowledgment. It also avoids adding an instruction that the model might echo instead of answering. No assertion that Sato could never have seen the crate; no imposed confession.

Prefer the single authored card as the source of truth for both player and model, with an explicit caveat: changing `src/data/empty-plinth.json` changes the journal's case-rules fingerprint even for semantically equivalent wording. If maintaining existing saves is essential, a model-context-only exact source-perspective substitution is possible without changing the case fingerprint, but adds special-case projection of one authored record. Avoid creating duplicated hidden facts or a broad replace-all of `you` in other records. Let the coordinator decide with autosave implications in mind before implementing either route.

Evaluate in a separate isolated snapshot when the serialized model slot is available: same exact Blood context and prior Sato canonicals, same Press ASK question and `seal` + `handoff` attachments, same schema/sampling/seed and bounded 1–2 paired requests, preserve raw outputs. Accept only if both grounded source attribution **and useful relevance** improve without forcing a formal action or altering available evidence/lead state. No throughput conclusion from a small quality trial. This wording proposal is a hypothesis, not an implemented or verified fix.
