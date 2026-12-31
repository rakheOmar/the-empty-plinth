# Still controls explicitly cancel large pending graphics loads

Exact baseline 4dd11cd production build (runtime29170a1), candidate source changed only HUD explicit intent and pending stage cancellation. Actual fresh mobile 390×844, software WebGL2, 4×CPU, 64 KiB/s and 150ms after initial Still Evidence screen, production Brotli original models. Actual tap 3D then wait partial room bytes >128 KiB. Tap visible Still, sample actual CDP room bytes and UI immediately and +5s, then tap 3D again, restore fast network and wait actual live draws. Baseline HUD still selected during effective archive view; Radix ignored selected Still toggle. Candidate same effective status, direct pointer/keyboard activation sends explicit intent even when selected. Ready Still pause/reuse and automated fallback unchanged. Dynamic renderer import and small pre-stage manifest preparation are separate; no claim that every possible request is canceled.

| Observed | Baseline | Candidate |
|---|---:|---:|
| Old room encoded bytes when Still tap completed | 197,248 | 218,248 |
| Old room bytes at ~5.1s | 536,560 | 218,248 |
| Additional bytes | 339,312 | 0 |
| Progress after Still | Loading room · 24% → 58% | cleared |
| Old request | continues, full 1,896,586 B | ERR_ABORTED |
| 3D retry | same old request | fresh request ID, original canceled |
| Actual recovered live WebGL draws | 100 | 168 cumulative |

One actual baseline and one actual candidate, no latency ratio/total retry byte saving claim. User-visible fallback screenshot each; both recovered after fast network. Candidate extra actual initial June actor case: Cast June selected, room loaded, June partly transferred (138,748 B), focus selected Still then keyboard Space. June canceled at 153,748 B (`net::ERR_ABORTED`), progress cleared, still effective; select Sato in Still without any hidden Sato GLB. Explicit choose3D starts fresh room and Sato, live current heading, no stale actor request, no page errors/external HTTP(S). Stage unit tests also verify explicit pending room/actor cancel, no late stale scene, fresh retry; ready Still resource reuse preserved. Independent review confirmed keyboard/pointer single dispatch and automatic fallback unchanged. This affects pending room/initial actor only; no art, case or model settings changed, no public deployment.

346 Vitest passed (one opt-in stress skipped, prior separate pass), TS clean, `build:local` all16 sidecars, seven Bun HTTP tests/83 assertions. Raw CDP traces, runner and logs included; screenshots private archive separately.
