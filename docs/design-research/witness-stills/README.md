# Candidate: witness-specific neutral stills

## Current state

Patch **unit/typecheck verified**; capture **not run**. Neither the browser/GPU nor Minico was started while the serialized inference pilot was active. No main project source or original models/scene were modified. Patch applicability and Node harness syntax were checked; after the model slot release, a separate project snapshot passed 23/23 scoped Vitest tests (3.93 seconds, maxWorkers=1) and TypeScript typecheck; a fifth image-controller transfer-safety test was added and the image-controller suite then passed 5/5 in 889 ms. The final 3 WebPs are intentionally not invented or included until real capture succeeds and a human/agent inspects them.

The authored 3D spec asks for Baku/Blender matching offline rendering. Baku on the user laptop is currently disconnected; this alternate process captures the existing Three.js game renderer and exact authored scene/model assets as runtime stills, not new 3D modeling or Baku offline output. Preserve Baku as the model-authoring workflow. No Blender, image generation, external art, or new model geometry is used.

## Capture after browser slot release

From `/workspace/scratch/26ebbbd6b481`:

```bash
node still-tier-candidate/harness/capture-stills.mjs --execute \
  ./the-empty-plinth ./still-tier-candidate/captures ./toolchain/browser-qa
```

The Node harness serves isolated markup on loopback via Vite, imports the actual `src/lib/stage.ts`, loads the original desktop room, cameras, authored seat anchor and witness assets, and sets `route=witness`, `mood=neutral`, `board={}`. It uses the game's real lighting, Three renderer, GLTF-loaded rig, authored initial idle pose, mug prop and camera. Reduced motion stops idle/parallax movement; three requestAnimationFrames settle the composition. It takes compositor screenshots of only the canvas (the game already applies its grade and grain over the final fallback image, so those should not be baked in). No app initialization, Blood, save, model-health polling, inference or story event is involved. It asserts 3D mode and actual original GLB requests; errors or a fallback produce a nonzero exit and no representational claim. It creates the original PNGs, neutral WebPs and capture-manifest with source/output hashes, sizes, exact requests/errors and viewport.

Desktop viewport 1920×1080 DPR 1, normal desktop open-panel layout (same runtime horizontal camera shift). Each WebP target ≤220 KiB (quality 83→71 if necessary), at most one witness-specific frame loaded in the still user flow initially, never fetched while live 3D. It retains the prior single generic anchor assets. The mobile CSS currently scales/crops the 16:9 image into the visible top header rather than exactly matching portrait camera projection; verify actual mobile crop/readability and face inclusion before accepting. If crop fails, capture explicit custom mobile viewport (true ≤767px; same runtime mobile camera projection and sheet height, top visible scene crop) and add a separate lazy mobile path, rather than distorting/copying a witness.

Do not enable mood variants automatically. All three neutral stills represent public selected identity, and cannot accidentally imply a concession, guarded conduct, or clue. Optional `STILL_CAPTURE_MOOD=1` can mechanically capture actual existing morph poses for a *later* explicit visual comparison, but only meaningful visibly distinct variants should be selected and wired; a neutral still is intentionally labeled archive rather than rendered live.

## Integration (after visual pass)

```bash
cd the-empty-plinth
git apply --check ../still-tier-candidate/witness-still-candidate.patch
git apply ../still-tier-candidate/witness-still-candidate.patch
cp ../still-tier-candidate/captures/witness-{arthur,june,sato}-neutral.webp public/fallback/
# use available Node/Vitest and project Bun toolchain
bun run typecheck
bun run test
bun run build
```

Candidate `stage-stills.ts` resolves only the witness anchor and known seated witness to a neutral still; if absent or broken, tries original generic witness chair, then establishing. Non-witness anchors use existing generic frames. A two-image controller rejects superseded load and error requests, and also guards actual DOM currentSrc against previous decoded pixels; repeated identical presentation costs no image request. Alt text names only the selected visual identity, no case truth. Different witness identity immediately hides stale old witness, even while new portrait loads; successful swaps honor reduced motion. Generic fallback has generic alt. No eager warming of all witness frames. The stage code does not start new witness GLB downloads while in ready still mode; latest desired identity and mood are applied upon 3D resume. A witness GLB failure on actual witness route selects still and allows explicit 3D retry, without implying different evidence or modifying game state.

Unit candidate adds 5 fallback image-controller tests: neutral selection/route bounds; request coalescing and reduced motion; stale decoded image / superseded witness errors; missing image fallback and cancellation; and visible prior witness ownership-transfer safety. Adds 2 mocked-stage lifecycle tests: still switches require no hidden witness GLBs, restore latest identity/mood; GLB failure switches to still and only retries on explicit 3D choice. Main existing stage/asset tests must still pass. Actual browser acceptance should check mobile and desktop, route navigation/identity swaps, degraded network/404 on one witness-specific image, no Minico inference, no witness GLB network fetch when still loaded initially or after toggling from 3D, and that unchanged transcript/board/report remains usable. Add asset integrity test matching captured source and WebP hashes when available. The scoped unit tests and typecheck passed on the isolated snapshot; no browser captures have been executed yet.
