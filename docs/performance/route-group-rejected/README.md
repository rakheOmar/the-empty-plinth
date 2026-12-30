# Rejected route-group code splitting trial

**Decision: keep Board, Interview and Report eager. Do not apply the candidate patch.** Unlike the earlier accepted lazy Three.js split, this moves essential investigation UI behind a new network request and did not reliably improve actual first gameplay actions.

## Paired build

Exact control and candidate base: 499f39d4ab0d9a03ac4a35974c1215698e02a213. Candidate only groups Board, Interview body/composer, Report body/actions in one dynamic chunk; Desk, Leads, Evidence, Passes, Timeline, Cast, Blood engine, Minico policy and validation, and navigation shell remain eager. No live model, GPU or storytelling changes. Measured using Vite 8.4.6, the existing generateBundle plugin and Node gzipSync, same source base and installed dependencies. Build manifests in attached JSON.

| JS | Control raw bytes | Control gzip bytes | Final candidate raw bytes | Final candidate gzip bytes |
|---|---:|---:|---:|---:|
| Mandatory entry | 717,566 | 216,129 | 621,009 | 190,081 |
| Deferred action routes | 0 | 0 | 101,318 | 29,633 |
| Entry + action group | 717,566 | 216,129 | 722,327 | 219,714 |
| Existing 3D chunk (separately deferred) | 660,042 | 165,820 | 660,048 | 165,827 |

Mandatory gzip saves 26,048 B / 12.05%, total entry+action gzip grows 3,585 B / 1.66%. CSS and WASM unchanged; no modulepreload of action routes. The earlier minimal probe before retry/prefetch code saved 26,855 B / 12.43%; not the final tested candidate.

Actual initial browser script transfer 216,339→190,266 B; after first action route 220,143 B, a 3,804 B increase over eager control. Previous module instrumentation identified Radix Select, ScrollArea, Popover and Checkbox as relevant shared dependencies, but renderedLength is pre-minification, not gzip.

## Actual cold mobile interaction

390 × 844, DPR1, touch/mobile, reduced motion, explicit Still, 4× CPU throttle; CDP 1.5 Mbit/s down/150ms latency, observed navigator.connection 1.3–1.55 Mbit/s, fresh browser contexts, HTTP gzip and cache disabled, same local static server, Minico health offline, no completion calls or GLB. Each trial begins fresh navigation, waits for live Skip intro, clicks then immediately enters the specified view. Actual first action is a typed question verified in the real input or an actual Radix board option selected and verified, not just shell visible. Browser/automation wall time includes navigation and actions; alternating order. Four cold runs per variant (two per route), no statistical universality.

| Route | Trial/order | Control ready ms | Candidate ready ms | Control click→control ms | Candidate click→control ms | Control full first action ms | Candidate full first action ms |
|---|---|---:|---:|---:|---:|---:|---:|
| Interview | 0 control first | 5117 | 4587 | 1822 | 1907 | 7806 | 7621 |
| Board | 0 control first | 5306 | 4786 | 1826 | 2355 | 9794 | 9555 |
| Interview | 1 candidate first | 4800 | 4672 | 655 | 1692 | 6025 | 7266 |
| Board | 1 candidate first | 5170 | 5093 | 2202 | 1546 | 11117 | 8917 |

Median initial ready across all 4 runs: 5.143 → 4.729 s (−8.1%). Median first real Interview edit: 6.915 → 7.443 s (+7.6% slower); median click→input 1.238→1.799 s (+45.3%). Second Witness pair total +20.6% slower with click→input +1.037 s. Median Board choice 10.456→9.236 s (−11.7%) but noisy, Board click→control 2.014→1.950 s (−3.2%), first Board pair click→control +0.529 s. Do not combine different actions into a universal performance claim.

Prefetch is speculative only on verified online 4g with downlink ≥2.5 Mbit/s, RTT ≤150ms, saveData not true; hover/focus deliberate intent or after active intro and a 1s+idle delay. Slow network disabled speculative prefetch, preserving actual first-route dependency. Explicit navigation always requests; shared Promise and React.lazy wrappers deduplicate.

## Adverse case

Actual first dynamic action-route fetch aborted with net::ERR_INTERNET_DISCONNECTED while preparing single Accession exhibit draft. Accessible fallback shown. Deliberate Retry fetched same URL successfully, preserved exactly one Accession pin + editable neutral question, input focused, no page errors. Actual search maintenance persisted journal, direct reload into saved Interview showed editable input in 6.051 s, unchanged saved command array and selection. This demonstrates graceful reconnect, **not** equivalent offline access: if connection drops after eager Desk readiness and before the deferred group ever loads, Board and Report cannot initially open. Keeping eager routes avoids that new dependency. All 8 normal trials had no page errors and no Three/GLB requests. Three lazy stage remains accepted.

Tests: 14/14 isolated loader, single and pair draft tests, TypeScript exit 0. No remote changes. Candidate is experimental and rejected, **not merged**.

## Reproduce

Use control checkout exact ref above and isolated second worktree, apply REJECTED-route-group-candidate.patch only in experimental worktree. Install/use same Bun dependencies. Run existing measure-build.mjs from each worktree root to generate manifest/module attribution and production dist. Run browser-qa.mjs with CONTROL_DIST CANDIDATE_DIST RAW_JSON, setting PLAYWRIGHT_PATH to the installed playwright-core and CHROMIUM_PATH to a working Chromium binary. Screenshots and raw browser logs included; no outside app data or model inference required.
