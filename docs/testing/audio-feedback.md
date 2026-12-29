# Gameplay feedback without relying on sound

All game audio follows UI and Blood state; it is never evidence, a validation rule, or a requirement for progression. The player may mute all audio, run without Web Audio support, or have an unavailable/slow audio request without changing the investigation outcome. Cue delivery is not awaited by the rules engine.

| Player action or result | Sound | Non-audio equivalent |
| --- | --- | --- |
| Change an actual board sketch value, choose another challenge slot, change interview stance/mode, select a witness or a finding | Quiet tab click | Visible selected value / pressed state, board entry tally, witness name, finding checkbox or count |
| Open a different collected exhibit; attach or detach a document | Paper | Exhibit heading and page count, attached/checked state |
| Search adds genuinely new exhibits | Discovery | New-exhibits slip with named records and live region; notebook evidence collection |
| Revisit a lead without a new exhibit, preview or rewind | Paper | Existing register, preview or pass state |
| Submit an admitted interview | Send | Current pending status, disabled operation controls, model status |
| Recorded actual reply | Reply | Interview log with new transcript entry |
| Recorded reconstruction or confrontation | Token | Updated board or reconstruction-saved message; still an account, not proof |
| Accept a genuine confidentiality promise | Discovery | Promise-recorded message, signed/private correction and protected reporting status |
| Gate mistake, admitted operation failure, or oversized question | Error | Visible text and alert explaining the actual problem; no sound-only hint |
| File the selected verified findings, confirmed by Blood | Stamp | Filed record and case-closed state |
| A committed action whose notebook projection failed | Error, then original result cue only after successful refresh | Text explaining that the recorded action is preserved and must not be repeated; recovered document/discovery/board updates |
| Room tone, optional score, hover decoration | Atmosphere only | No unique clue, success/failure signal, timer, or instruction |

An unchanged, invalid, blocked, or read-only edit does not receive positive feedback. Draft edits use the short tab click rather than the stronger saved-reconstruction cue. Cue playback exceptions and rejected promises cannot abort an admitted game operation or change acceptance; refresh keeps its original completion cue without repeating the mutation.

## Player preferences and focus

- The stable accessible mute control is **Mute game audio** (aria-pressed indicates the mute state), not “sound effects” only. It covers room ambience, optional music and effects. The mute preference persists.
- The OS reduced-motion preference independently suppresses optional hover and interview suspense as a reduced-stimulation choice. It does not silently turn on global mute or remove functional cues. Runtime changes stop/cancel those decorative sounds.
- Hidden tabs stop playback and cancel pending optional score. Restored foreground can resume cached room ambience. A hidden, muted, disconnected, navigated-away or completed interview cannot replay a late score.
- Audio requires a user gesture, loads lazily, and continues to avoid overlapping sound storms or stale clicks. There is no poll, active audio-dependent clock or microphone.
- The game remains a silent, keyboard-operable document investigation: alerts, transcript log, evidence labels and counts, board values, findings, and report status communicate the same meaning.

Automated unit checks cover effective UI changes, rejected/unchanged/closed edits, score preference changes and aborts, mute control accessible state, actual success/failure cues, refresh recovery without repeated mutation, and identical game-state results with silent, synchronously failing or asynchronously rejecting audio adapters. These are source/SSR checks, not claims of a new physical-device listening or browser playtest.
