# Offscreen witness geometry: actual observed dirty-frame submission win

Base `31a3c68` vs exact isolated patch `d4969d104b700fb5fe8dc533f4aec65852f87cf3c5ec3814db4502484efac44a`. No geometry, material, animation, room or cast asset was modified. Candidate 19/19 stage-character tests pass (2.15s scoped test process), TypeScript passes. Actual standalone browser harness imports real production makeStage and real project GLBs, not a mocked renderer or model. Vite builds 1.15s / 0.778s, not compared as app startup.

## Acceptance result: actual browser
Chromium WebGL2 forced SwiftShader software renderer, same 390×844 DPR1 portrait viewport, reduced-motion for deterministic pose and equivalent 522px notebook sheet projection. Real renderer ready, same desk-mobile, witness-arthur-mobile, mug GLB requests in both arms. Both load actual Arthur, enter Evidence, then independently cause one dirty render by changing actual witness mood on the same stable Evidence anchor, without camera transition. Count WebGL2 calls and triangle parameters at the actual rendering API; startup/PMREM excluded from measurement.

| Matched actual frame | GL draws control → candidate | Submitted triangles control → candidate | Full screenshot comparison |
|---|---:|---:|---|
|390×844 Evidence neutral|19 → 13|43,076 → 23,208|Pixel-identical|
|390×844 Evidence dirty|19 → 13|43,076 → 23,208|Pixel-identical|
|390×844 visible Interview|18 → 18|48,884 → 48,884|Pixel-identical|
|844×390 landscape Evidence (same rotated lowPower stage)|26 → 26|54,374 → 54,374|Pixel-identical|
|844×390 landscape dirty|26 → 26|54,374 → 54,374|Pixel-identical|
|390×844 stable idle window after Evidence|0 → 0|0 → 0|existing idle fix retained|

**Exact affected frame reduction:** 6 of 19 GL draw calls (31.58%), 19,868 of 43,076 submitted triangles (46.12%). This is submission work, *not measured latency, FPS, battery, whole-app performance or an additional idle win*. Current GLB primitive inspection: Arthur-mobile 9,300 skin + 1,500 eyes + 5,300 wardrobe + 1,450 eyelashes =17,550 unique model tris; mug868 =18,418 unique triangles. Actual GL baseline draw calls include an extra 1,450-triangle pass because the eyelash/hair primitive uses BLEND and doubleSided material. Exact actual subtraction is therefore 19,868 submissions, rather than the preliminary 18,418 unique-triangle estimate. No claimed model simplification.

All five actual full canvas screenshot pairs are **byte-identical PNG SHA and 0 differing RGBA pixels (1,645,800 tested pixels across five pairs)**. Raw pixel diff per image in `pixel-diff.json`. No page errors or console warnings in mobile matched runs. Scene still genuinely responds to visible Interview reveal and landscape rotation; geometry cull guard keeps potentially visible group in draw path. Mock tests also cover shadow-enabled desktop, cast drag, reduced/normal motion, transition, restore after a rendering exception, group identity, mixer pause, and unchanged GLB loads.

Candidate's guard reuses current padded world bound/current camera frustum, only desk/lowPower/no shadows/no transition/no drag/current bound. Temporarily hides the definitely excluded group only during synchronous renderer.render, finally restores its prior visible state. This does not alter scene parent, picking, asset lifetime, applied expression, or animation. No lights/cameras in any authored character/mug GLB. Existing idle zero-draw behavior remains.

This is a single actual matched frozen-pose stage comparison, not statistical real-phone/GPU benchmark. Software rendering is deliberately used in the available VM; model inference not involved. Browser harness and source patch included for reproduction.

Desktop additional bounded shadow-enabled pair also completed; actual Evidence 72 draws/159,818 tris unchanged and 1,176,000 pixels exact, visible Interview 68/159,298 unchanged with one of 588,000 pixels differing. Do not claim all desktop screenshots byte-identical. No cull path when shadows on. See desktop-result.md and raw desktop/pixel-diff.json.
