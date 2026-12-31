# Actual GLB transfer compression and WebGL stage readiness

Candidate isolated from production source until the actual A/B completed. Same exact build, same existing original Baku-derived models, same text compression. Four fresh 390×844 mobile Chromium contexts ABBA, cache disabled, software WebGL2, reduced motion, 4× CPU, 4 Mbps downstream, 150 ms latency. Actual Evidence route then tap 3D, wait for live canvas opacity 1 and actual draw calls. All four rendered WebGL2 with 100 native draws, no page exceptions or external requests; no model completion. Each of the 12 real HTTP GLB responses (room, Arthur and mug) decoded to SHA256 identical to exact original file. Raw browser and server traces included. No geometry/material/skin/animation or renderer source edits; no pixel identity or physical-device FPS claim.

| Measurement | Identity | Brotli4 | Difference |
|---|---:|---:|---:|
| Actual three GLB encoded bodies | 6,190,436 B | 3,276,956 B | 47.06% fewer |
| 3D tap to live draws median | 23.624 s | 19.312 s | 1.22x (18.25% lower) |
| Full 16 models archive representation inventory | 42,882,820 B | 25,163,805 B | 41.32% fewer |

Raw stage A 23.557/23.692s, B 17.686/20.938s; both candidate trials faster, small sample and shared VM/software renderer. This is not whole-app speed. Full inventory is compressed-file byte count, not all models downloaded at once. `X-File-Size` is original decoded size for Three FileLoader progress (r188 `FileLoader.js` prefers it to compressed Content-Length). Candidate uses scratch Brotli files with no supported gzip GLB variant. Production integration uses the same compression parameters/bytes, build-time sidecars under `.glb-brotli`, original and encoded SHA verification, fixed allowlisted original GLB routes, no direct sidecar endpoint, original MIME, exact HEAD metadata, stale/missing identity fallback. `bun run build:local` builds and prepares sidecars; normal `bun run build` unchanged. No runtime GLB compression or retained multi-MB model buffers; sidecars are ignored dist files.

Evidence includes original scratch A/B candidate and raw results. To reproduce candidate use exact source build, create sidecars with same Brotli4 (see sidecars.log and candidate path), run servers.js and Chromium harness beside toolchain. Final integrated real server smoke is recorded separately.

## Final integrated production verification

Fresh `bun run build:local` passed and produced all 16 verified sidecars, exactly the measured inventory. Seven real Bun HTTP contract tests/83 assertions passed, including raw decoded Brotli equality, original `X-File-Size`, compressed HEAD length, gzip-only identity fallback, blocked sidecar manifest path and stale-original identity fallback. The final integrated production server then ran an additional cold mobile Chromium pass under the same ABBA profile: actual 3D live in 19.167s, all three HTTP200 Brotli GLBs exact decoded SHA, 100 native WebGL2 draws, no page exceptions/external. Actual HEAD desk: compressed 1,896,586 B, original size 3,966,976 B, `model/gltf-binary`; direct sidecar manifest 404. One observed final server initialization including all hash validations was 627.7ms (not stable benchmark). No model or public deployment. Raw final evidence in `final/`.
