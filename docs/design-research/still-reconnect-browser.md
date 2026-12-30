# Actual reconnect regression verification: 5fba428

Exact isolated production build of Git `5fba428521839db185208b739100221fd9c86da1`, Blood WASM SHA-256 `1cbb69f25d88c2429998f20057ad97bd73b21531db6683843aebb8899817b8ec`, case SHA-256 `3a36c6215fec1251c2989588f279f3f18aaa994209553534d33ca7d19e061b23`. Vite build passed, genuine Chromium 390×844 Still route. No model calls; health endpoint deliberately offline.

Reproduced **exact same degraded condition** that failed in 5be1d71:

1. Genuine Arthur WebP loaded successfully (HTTP 200, 1920px natural width).
2. Browser became offline, and detective selected Mina Sato on the existing Interview route. Preferred `/fallback/witness-sato-neutral.webp` and generic `/fallback/witness.webp` failed with `ERR_INTERNET_DISCONNECTED`. The already cached genuine establishing room still displayed instead (1920px natural width). No previous Arthur image shown with new witness.
3. Browser became online, with actual offline/online browser events verified. The same route requested the preferred Mina WebP **once**, obtained HTTP 200 and visibly displayed it (1920px natural width, alt “Archive still of Mina Sato seated across the investigation desk”). No navigation, fake artwork or model response.
4. During the observed transition, MutationObserver plus animation-frame checks detected no stale Arthur image under Mina's selection. After recovery, an additional 900 ms observation found no duplicate preferred request or still polling. Page errors: 0; completion requests: 0; one expected deliberately aborted health check.

**Passed.** The prior reproduced defect is closed on this exact asset and runtime snapshot. Three actual screenshots show Arthur, the offline fallback without wrong witness, then correctly restored Mina. This is a targeted observed recovery, not a claim about all devices or arbitrary networks.

Evidence archive: `still-reconnect-5fba428-results.zip` (SHA-256 `d1c8b8c5f7a294749c84a89266aad10f5df99ea5cf2c15db20954640c91bff4d`), exact tested source identifiers, runnable harness, build log, raw HTTP/request/event evidence, screenshots and visual contact sheet.
