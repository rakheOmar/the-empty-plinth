# Actual desktop shadow-enabled control

One bounded additional pair completed, no timeout/retry. Same exact builds and actual stage, 980×600 desktop reduced motion, DPR1, actual desktop room/witness GLB requests (desk-desktop, witness-arthur, mug). Device uses the high-power desktop path, whose shadowMap.enabled is true and group culling gate false. Same software SwiftShader renderer; this is not physical GPU latency.

| Matched actual frame | Control/Candidate draw calls | Control/Candidate submitted triangles | Full screenshot |
|---|---:|---:|---|
|Evidence neutral|72 / 72|159,818 / 159,818|Pixel-identical|
|Evidence dirty|72 / 72|159,818 / 159,818|Pixel-identical|
|Visible Interview|68 / 68|159,298 / 159,298|One pixel differs|
|Idle|0 / 0|0 / 0|No new idle claim|

Both actual desktop Evidence full frames are byte-identical PNGs, 1,176,000 pixels exact. The visible Interview full frame has **one differing pixel out of 588,000** (x575,y342, max channel delta42), despite identical draw count and triangle stream on the explicit shadow-enabled no-cull path. This is consistent with software raster variation; no claim of exact desktop visible pixel parity and no extra timeout/retry. Zero page errors, same three GLB requests. Combined with five portrait/landscape pairs, 3,409,799 of 3,409,800 RGBA pixels are equal. Raw separate desktop harness, results, pixel diff, screenshots retained under desktop/.
