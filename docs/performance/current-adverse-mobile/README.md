# Current adverse-condition mobile Still smoke

Actual verified production build at `0246774` (330 passing tests), subsequent commits before the run data/docs only. Same gzip serving and CDP profile as the earlier lazy-3D experiment: Chromium 390×844 viewport, DPR1, reduced motion, muted, cache disabled, 4× CPU, 1.5 Mbps down, 150 ms latency. This is one current-browser smoke, not a new paired speed comparison or a physical old-phone result.

- Successful corrected run: ready for intro interaction at 4.912 s from navigation; actual visible Evidence interaction at 7.146 s. Cold initial transfer 477,012 total CDP-encoded bytes, mandatory JavaScript 221,350 bytes; no renderer chunk, cast manifest or GLB in entire Still session.
- First trial already reached cold ready at 5.113 s and actual visible Evidence. Harness selected the first identical hidden index label instead of the visible heading and timed out; original screenshot/raw preserved separately. Corrected only the locator; same budget/profile, no source change.
- Real UI accepted the maintenance search. CDP actually switched network offline (`navigator.onLine` false), then real UI accepted Annex search and showed collected evidence. Exact saved commands were maintenance then annex, no repeated search/commit.
- Restored throttled connectivity (`navigator.onLine` true), local controlled health endpoint returned actual HTTP200 after initial 503, and the app displayed Minico ready and correctly decoded Arthur-specific archive still. Journal was identical after reconnection. Actual seven checks passed, no page exceptions, no actual model completion; one expected console error for controlled initial health503. Health endpoint was controlled, not live Minico; the link state change and documentary rules/accepted journal were genuine.

Raw actual CDP request records, timings, screenshots and exact driver archived. No claim that this single current run establishes a speedup over previous trials.
