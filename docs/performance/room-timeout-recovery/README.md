# Real slow-network room timeout cancellation and retry

On exact 2b75605 before source edits, fresh mobile390×844 Chromium software WebGL2, 4× CPU, disabled cache, normal network to reach Still Evidence, then CDP 64 KiB/s bidirectional and 150ms, actual tap 3D. Identical existing room GLB identity HTTP response (3,966,976 B), original pre-sidecar loopback proxy. Browser Network.dataReceived encoded body byte counts for the same real request. User-visible timeout fallback, screenshot then deliberate five-second wait, retry while still slow, after 1.2s restore fast network. One baseline, preliminary implementation, final implementation with disposal review. No simulation of response bytes or timings; no model. Baseline 2b75605 and candidate/final exact source snapshots archived in Git. First two harness runs mislabelled local `blob:http://127...` embedded image URLs as external; no actual external HTTP(S) requests. Final harness corrected check, no page errors or external HTTP(S).

| Actual | Baseline | Preliminary | Final |
|---|---:|---:|---:|
| Body bytes at fallback | 1,305,132 | 1,287,132 | 1,280,132 |
| Same abandoned request bytes at +5s (including screenshot overhead) | 1,686,132 | 1,287,132 | 1,280,132 |
| More bytes during sample | 381,000 | 0 | 0 |
| First request canceled | no | ERR_ABORTED | ERR_ABORTED |
| Distinct room request on retry before restoring speed | no | yes | yes |
| Actual live native draws on recovery | 168 | 168 | 168 |

Final sample interval 5.199s; baseline 5.806s, preliminary 5.684s. Baseline eventually completed original request when network restored; candidate fresh retry necessarily downloads from start, so **no total retry bandwidth or latency-speed ratio claim**. Failure to cancel matters when staying in Still, on poor connections and repeated retry. All completed and recovered live. Browser fallback screenshots archived separately. Baseline data 381 KB continued after visible fallback, candidate/final none.

Room-only native abortable fetch preserves progress via decoded X-File-Size or unencoded Content-Length; parseAsync of original GLB bytes. Attempt identity and abort ownership govern timeout, dispose, late parse disposal and subsequent anchors/actor continuations. No global Three manager abort, no actor transport changes or art edits. Still during pending remains intentional warm-up; ready Still reuse remains. Parse cannot be forcibly interrupted, so late scene is discarded once even after disposal. Timeout 20s unchanged. Fetch retry starts independent request (avoids Three FileLoader same-URL coalescing). Tests cover timeout abort/fresh signal, no late parse on held download, dispose during held download/parse, late stale room discard after retry. TypeScript clean, 337 Vitest pass (one opt-in stress skipped), build:local passed 16 sidecars, 7 Bun proxy tests/83 assertions.

Final exact production compressed-path smoke: fresh mobile, 4×CPU/4Mbps/150ms, 15.299s live observed (not a paired speed measurement), three HTTP200 Brotli GLBs all decoded SHA identical, 100 native draws, no page exceptions or external HTTP(S). Confirms new native room fetch decodes verified sidecars and normal stage starts; no physical GPU or public deployment claim. Raw traces in `compressed/`.
