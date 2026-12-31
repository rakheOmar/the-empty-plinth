# Native Web Audio browser smoke (30 Dec 2026)

Exact production snapshot: `0246774` (runtime `8dbf8cc`); Chromium 158.0.8127.0 headless, 390×844 touch/mobile and 1365×900 desktop with reduced motion. Built from a clean Git archive with the original project assets; audio is not mocked. No new music, assets, or source edits.

The driver observes native AudioContext construction and state, response ArrayBuffers, native decodeAudioData, and native AudioBufferSourceNode.start/stop calls. Wrappers call original methods and attribute decoded buffers to actual local MP3 response URLs. Trusted touch/click input unlocks the native context. No model output is generated: loopback health is a controlled successful response, while three actual completion requests are deliberately held then aborted after cancellation. Visibility is explicitly a **synthetically dispatched visibility event**, not a real operating-system tab/background or phone interruption. Headless native audio evidence is **not** a physical listening, auditory quality, or iOS/Android-device claim.

| Observed before mute-persistence reload | Mobile normal motion | Desktop reduced motion |
| --- | ---: | ---: |
| Checks passed | 6 | 5 |
| Native contexts created after a trusted activation | 1 | 1 |
| Local audio requests / HTTP 200 responses / decoded buffers | 6/6/6 | 5/5/5 |
| Actual successful native source starts | 12 | 8 |
| Ambience native loop starts | 3 | 2 |
| Tension native loop starts | 2 | 0 |
| Tension MP3 fetches | 1 | 0 |
| Held-and-cancelled completion requests | 2 | 1 |
| Page errors / external requests | 0/0 | 0/0 |

Both native contexts reported running during genuine user activation. Native audio clocks had advanced to 0.662 s (mobile) and 0.633 s (desktop) at first snapshot. Each profile decoded the real original paper, ambience, tab, discovery and send clips (200 responses); mobile additionally decoded the 12-second mono optional tension loop. All decoded at 44.1 kHz. Mobile native tension started approximately 1.195 and 1.200 seconds after the corresponding send cue, and its second start reused the single downloaded/decoded buffer. Cancel stopped the first tension loop. Synthetic hide stopped the second tension loop and the ambience source immediately; foreground restored cached ambience without replaying the stale tension. Mute stopped native ambience, prevented further native starts while the player navigated, and persisted through an actual reload. Unmute resumed cached ambience without another fetch. After reload a trusted gesture with mute still on created no native AudioContext in either profile.

Reduced-motion desktop retained native ambience, discovery and send cues during the held interview; neither fetched nor started tension, even after 1.8 seconds of pending time. Only deliberate maintenance search was persisted in each journal: `[{op:"search",id:"maintenance"}]`. Cancellation, audio preferences, synthetic lifecycle transitions and actual reload added no testimony or other journal commands.

Evidence archive contains exact snapshot and source asset SHA-256s, reproducible driver and run script, build log, native event and request traces, and actual browser stills documenting the UI states. The screenshots document the corresponding UI, not audible sound. The smoke does not independently cover every effect, physical output, or gain envelope.

Private Library archive: `libfile_6dd52c1ac7bc8191a448c68e57dca9ba`; 2,306,484 bytes, SHA-256 `aef9ad9253a36ee84d40ffb9a45c20f5c3d3d64ed3d49cb4ec32a24bf007dbec`. ZIP integrity tested.
