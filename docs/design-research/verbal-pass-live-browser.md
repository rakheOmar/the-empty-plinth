# Actual two-pass Minico browser acceptance

Exact isolated production build of Git `4c532eff6156c6cce57c54dfcff065e3258988cb`; Blood WASM SHA-256 `bfc13074048d68d4ef61463b92e6b5fcaa67924a50f0683094ae718ced8357a9`, case SHA-256 `61022366b263056bfabc7c53750fc2222518d945786b0ad23a5443771f1f5c32`, policy SHA-256 `9fe88b573f4a888a8a09b81eea86dcd16136d4dfc72acc03212e1712a6cd3e8d`. Desktop Chromium 1365×840, Still mode. Fresh local case; actual pinned Minico M2.1 1.7B Q4_K_M through pinned llama-server b13368 on private loopback, four CPU threads. Model and executable SHA-256 verified against the project manifest. Both actual model calls forwarded to the model unchanged. No mock response, direct state mutation, forced differing answer or retry.

## Actual scenario and result

Question in **both** passes: “Walk me through your evening shift. Where were you?”

| | Pass 1 | Pass 2 |
|---|---|---|
| Investigator interaction | Deliberate Ask, no exhibits | After genuine documentary searches and explicit legal confirmed rewind, deliberate same Ask with three reviewed/attached exhibits |
| Actual Minico selected option | `hold-line` | `hold-line` |
| Raw model answer (before rules canonicalization) | “I stayed from 18:00 to 20:00 at Alderbrook Civic Hall.” | “I stayed at the desk from 18:00 to 20:00.” |
| Actual **recorded statement visible to player** | “I stayed at the desk from six until eight. That's what I signed.” | “I stayed at the desk from six until eight. That's what I signed.” |
| Exhibits shown | None | West door and annunciator log; Annunciator inspection; Synchronized exterior footage |
| HTTP response | 200 | 200 |
| Observed browser request-to-response JSON | 14.507 s | 15.668 s |
| Native model processing | 14.343 s | 15.594 s |

The Blood authority selects the authored canonical formal statement for an accepted `hold-line` response, not the raw generated paraphrase. Both recorded statements were therefore correctly identical. The Passes UI matched the identical question in the two recorded passes and displayed **“Same wording · Exhibits differ”**, **0 of 1 changed wording**, two distinct numbered records, correct original wording and exact exhibit provenance, no fabricated highlight. It explicitly says wording differences are not proof of a contradiction. This scenario did **not** force Arthur to concede, and does not establish that a second pass always changes an answer. The unchanged formal response is a valid honest outcome of actual model behavior and the rules.

The legal second pass was available after the first record; the player then collected security, verified panel, searched alley, confirmed Start pass 2 and reviewed/attached all three real records. The exact saved journal sequence is `commit, search, search, search, rewind, commit`. No model call from browsing, search, rewind or comparison. Exactly two successful model completion requests, no retries, no HTTP errors, no failed requests and no page errors. Both recorded answer cards had equal 146.55px measured widths and no horizontal overflow; screenshots show both answers and source provenance. These observed timings are not general performance claims.

**Passed actual live acceptance.** Native model server and browser were stopped after the two requests.

Evidence: `verbal-pass-live-4c532ef-results.zip`, SHA-256 `092e80d366f1bb44c171f0f1481e32b3592343adad1b570938473bfe8335a316`; includes exact project identifiers, verified model manifest/integrity, local model server timings, real model request/response JSON, accepted command journal, visible recorded wording, paired provenance, production build record, executable harness and nine actual original screenshots. Contact sheet and notebook crop derive only from those real captures.
