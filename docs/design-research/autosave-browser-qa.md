# Browser acceptance: local case journal

## Exact tested snapshot

- Git commit: `bda430783c2647d8b4a42deb76abb4e99885c40c`
- Blood WASM SHA-256: `121367beb079e4382201f2d8901d17d088535b283effd3644f41509d2b141149`
- Authored case SHA-256: `3a36c6215fec1251c2989588f279f3f18aaa994209553534d33ca7d19e061b23`
- Fresh isolated Git archive, TypeScript check and production Vite build passed.
- Headless Chromium/Playwright on VM; static-render mode with Minico endpoint deliberately aborted. No testimony mocked, no accepted commands forged. All gameplay driven through visible controls; localStorage read only except explicitly injecting corrupted checkpoint for the corruption test.
- First harness attempt reached reporter exhibit and journal correctly but used obsolete DOM heading ID; corrected harness and reran exact already-built snapshot.

## Accepted game flows

| Scenario | Result |
|---|---|
| Documentary press search, open bulletin, save and reload | Actual collected exhibit and exact command journal restored |
| Verify clerk by reviewing collected reporter bulletin | Custody acknowledgment collected via real verification gate |
| Select custody, preview, confirm permanent final filing | Exact accepted file command, one finding only, no unselected recovery outcome |
| Reload and browse filed case | Identical official document; no repeat filing or further search/attachment controls |
| Cancel and confirm restart (filed and open cases) | Cancellation preserves accepted journal; confirmed restart clears case only and preserves separate mute setting |
| Inject malformed local checkpoint | Raw bytes preserved and fresh play blocked; Cancel preserves it; explicit replacement starts fresh |
| Sequential same-origin tab conflict | Newer journal preserved; stale tab can investigate in memory only, cannot replace save; explicit reload restores newer checkpoint |
| Mobile 390×844, CPU/network throttling | Actual press/clerk play, reload to collected evidence, selected final filing and immutable report reload |

All eight assertions groups passed. Completion calls: **0**; page exceptions: **0**; HTTP errors: **0**. Eighteen expected offline Minico health request failures; one superseded scene image request aborted during route transition.

### Timing observations (one run, not device-wide benchmarks)

| Reload from navigation start to verified visible saved content | Observed |
|---|---:|
| Desktop collected exhibit (1440×900) | 562 ms |
| Desktop filed report | 3,236 ms |
| Mobile collected exhibit (390×844) | 6,124 ms |
| Mobile filed report | 6,083 ms |

Mobile Chromium CDP applied 4× CPU slowdown, 150 ms network latency, 1.5 Mbps download and 0.75 Mbps upload. Times include page boot and Blood replay; not comparative speed-up claims, not physical-device measurements. The sequential tab test checks stale-writer detection, not atomic concurrent compare-and-swap.

Evidence archive: `autosave-browser-results-bda4307.zip` (SHA-256 `c8398b0eee88f622003f5a80440f0ba4328c4615821d55e6efe6c424db6081b0`), contains corrected full harness, build/typecheck records, exact snapshot, console and request logs, raw results JSON, 22 actual screenshots, desktop/mobile contact sheets. The above acceptance applies only to this commit; later WASM or journal compatibility changes require rerunning against the new exact artifact.
