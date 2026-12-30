# Minico advisory health lifecycle — actual browser request-count comparison

The independent candidate was prepared against exact `880fffd90f74260f5a751ecfee844f760c1ca6c5`. The original game-runtime effect probes at a 25-second interval regardless of document visibility and has no immediate visibility/connectivity-return probe. Its 3-second transport deadline, one-in-flight suppression, model-health revision and interview guards are useful and preserved. Health is advisory, not a gate for starting an interview or doing documentary work.

The candidate owns one foreground interval and one abortable health probe. Hidden tabs clear the interval and cancel their own advisory probe. Returning visible immediately probes. An observed offline→online transition invokes one immediate visible probe; repeated online events without an intervening offline event are ignored, and the regular interval is reset to avoid a near-coincident duplicate. `navigator.onLine` is **not** a health verdict, nor does it disable visible regular checks: the default same-origin proxy can reach a loopback service despite that flag. Cleanup removes event listeners, clears the interval and aborts only this monitor's active probe. The existing revision/interview result guard remains, plus identity/visibility checks against obsolete probe results. No interview cancellation, model prompt, inference, engine, evidence or state-rule change.

`model-health-lifecycle.patch` SHA-256 `591c936318a5e0529cfd8b6bc207681eb932a4968493172caf89321e594d4cfe`; clean `git apply --check`. Candidate exact isolated source passed **58/58** tests across four files (`model-health-monitor`, `game-machine`, `game-operations`, `minico-client`) and TypeScript. Both isolated production builds passed.

## Actual browser comparison

Chromium production builds, 390×844 DPR1 mobile Still, reduced motion, a fresh case per arm. The browser driver's initialization script replaces **only the 25000 ms `setInterval` callbacks** with a manually triggered registry to advance scheduled opportunities without claiming wall-clock measurements. It sets synthetic document visibility and navigator-connectivity hints and dispatches synthetic lifecycle events. Actual application Fetch requests through `/minico/health` are counted via Playwright network interception and receive controlled HTTP responses (including a held response). This is an actual browser/network request-count fixture, **not** a native operating system background-tab/connectivity test, actual Minico server health or latency/battery/throughput benchmark. No Minico completion route was called; no page errors.

| Matched check | Control | Candidate |
|---|---|---|
| Initial visible request | 1 | 1 |
| Three hidden scheduled interval opportunities | 3 real requests; timer retained | 0 requests; timer cleared |
| Visibility return before next scheduled opportunity | No immediate request | 1 actual fresh request |
| Visible with navigator offline flag | Actual health request returns 200; status online | Actual health request returns 200; status online |
| Reconnection, then duplicate online event | No immediate request | Exactly 1 immediate request; duplicate adds 0 |
| Held older 503 health request, hide, return, release | Older request eventually reports offline | Old fetch aborted (`net::ERR_ABORTED`); fresh 200 reports online, late older response does not overwrite |
| Completed fixture total health attempts | 6 | 6 |

Candidate reduces hidden traffic and reallocates probes to foreground/reconnection, not a whole-fixture request reduction. Aborted request is counted in the candidate's six attempts. There are no synthetic model responses or evidence mutations. Screenshots show the real app HUD before/after held-response release but are not a performance benchmark. The raw JSON preserves every request, actual abort, interval and status snapshot. Unit tests separately cover initially hidden, hidden across intervals, obsolete probe identity/revision, interviewing guards, overlapping intervals, duplicate online events, visible loopback with offline hint, hidden reconnect and disposal.

## Reproduction

The paired driver and isolated build shell script are in this archive. They use the exact base commit, apply the exact patch in a separate snapshot only, run the four scoped test files and typecheck, build both production variants, start temporary loopback-only Vite previews on 5347/5348 and run Chromium with intercepted health transport. No real model server is needed. The script relies on the local verified Bun, project dependencies and Chromium harness. Keep results in the isolated experiment workspace; do not treat the 25s controlled callbacks as wall time.
