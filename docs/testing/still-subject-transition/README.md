# Clean archive-still subject cuts — paired actual mobile browser QA

Exact baseline 5551388bf64dceee47da24c33102b0d8612292e2 and isolated patch SHA-256 4729623bb95ed43e5832dfda19d83085897fd40ead27b0e6bf4c479a010ca97a. The fifth independent player had seen a ghostly person over the desk box during an Evidence → Interview transition (actual novice5 screenshot 04). Existing 250 ms CSS opacity motion was applied to the incoming and outgoing layers on semantic scene changes.

Patch preserves the actual loaded-frame witness ID distinction already present, cuts both layers only when desk/person or witness identity changes, when no prior safe frame remains visible, or on reduced motion / explicitly instant requests. Same-subject desk navigation keeps the existing crossfade. The spare buffer is made instant/invisible before source replacement so an old fade-out cannot reveal different subsequently decoded pixels during rapid selection. No changes to assets, geometry, Baku, renderer, model, journal or retry logic. A safe desk stays visible while portrait pending. Stale prior witness hygiene and exhaustion behavior (blank only when no safe frame is available) remain unchanged.

## Actual result

TypeScript and 24/24 scoped tests (stage-stills, stage-host) passed; both isolated production builds passed. Paired actual Chromium 390×844, normal motion, explicit Still. Real WebP loads through local production Vite previews. Controlled delayed HTTP response for Arthur, actual computed opacity sampled at RAF, actual screenshot without disabling animations. Separate fresh contexts recreated previous offline/reconnect fallback. No model completion, external attempts or page errors.

| Actual condition | Control | Candidate |
|---|---|---|
| Desk → desk overlap | 10 sampled frames (both layer opacities > .01) | 11 sampled frames; ordinary fade preserved |
| While Arthur HTTP response held | desk 1.0; portrait 0.0 | desk 1.0; portrait 0.0 |
| First sampled frame after portrait activation | portrait 0.0; desk 1.0; both 0.25s transitions | portrait 1.0; desk 0.0; both 0s |
| Desk/witness ghost overlap | 13 RAF samples with both opacities > .01 | **0** |
| Arthur→Sato | no two-witness overlap; first active portrait 0/fades in | no two-witness overlap; first active portrait 1 |
| Offline Sato recovery | prior Arthur hidden; safe cached desk; preferred Sato HTTP 200 requested once on return | same, recovered instant 1/0 on first sampled frame |
| Total fallback fetches in fixture | 9, 2 intentional offline failures | 9, 2 intentional offline failures |

Both arms passed all 4 checks (8 across paired). Frame sample counts are not timing measurements (arms have unequal screenshot/host processing time). No wall latency, performance, battery or model claim.

Genuine raw transition screenshots directly reproduce the old ghost and show the corrected clean portrait. RGB comparison cropped the same unaltered top 390×312 rectangle (HUD/scene) of actual screenshots: baseline transition vs settled differed in **100,426/121,680** pixels (max-channel difference 171); candidate transition vs its settled image **0**; baseline vs candidate settled crop **0**. This is exact scene-region comparison, not a claim of identical entire screenshots. The actual pair is `control-arthur-transition.png` and `candidate-arthur-transition.png`. The archive contains original complete PNGs and raw opacity sequences, not recreated/composited images.

The controlled offline test uses Playwright browser offline and aborted image transport, not a physical phone connectivity test. Real app fallback and reconnect behavior is observed; no actual remote service or Minico model call. Existing explicit stale-witness hide can still leave an empty stage while no safe frame is available; this patch prevents a new overlap/dissolve and does not fabricate an additional placeholder.

Exact patch, scoped tests log, actual paired runner, source snapshot, raw samples and build/browser logs are included. Main repository was not edited by the QA agent.
