# 3D Production Prompt — *The Empty Plinth*

> Copy everything below the horizontal rule and give it directly to an experienced cinematic 3D environment/gameplay implementer.

---

## Brief

Build a browser-playable 3D presentation layer for ***The Empty Plinth***, a civic hall procedural detective game powered by the existing **Blood** engine (`investigation.blood` via `build/engine.wasm` / `web/engine.mjs`, matching `build/engine.exe`) and live **Minico M2.1** witness inference (`cli/minico.mjs` against a local `llama.cpp` server).

**Core deliverable:** One richly crafted, **fixed-camera interrogation desk** inside Alderbrook Civic Hall on the morning of its centennial opening (08:15 local time), anchored by **Arthur Bell seated across the desk as the default hero witness**, with **June Bell** and **Mina Sato** switchable into the same seated interview anchor as Blood/Minico state permits. Author offline in **Baku / Blender**, export as **glTF 2.0 (`.glb`)**, and render in **Three.js** with **crisp, accessible HTML evidence overlays** and **matching offline fixed-camera still renders + character portrait stills as the fallback tier**. Include 3D assets for the full cast in fixed-camera story and evidence views.

Do not build an open-world hall, free-roam movement, multi-room traversal, character walking/locomotion, lip-sync, audio, or unrelated features. The scene's sole job is to make one grounded, photoreal civic investigation desk—and the seated witnesses across it—feel human, tactile, legible, authoritative, and effortless to play.

---

## Authoritative Game & Engine Contract (Read-Only)

Treat `STORY.md`, `DESIGN.md`, `case/empty-plinth.json`, `investigation.blood`, `cli/play.mjs`, `cli/minico.mjs`, and `web/engine.mjs` as the single source of truth. **Do not alter Blood validation rules, case facts, lead prerequisites, witness disclosure rules, or Minico schemas.**

### What Blood owns (`op` dispatcher)
Every state mutation and truth check must round-trip through the Blood engine using prefix `'investigation\n'` with `{ case_file, state, command }` (via `openEngine` in `web/engine.mjs` or a local native bridge to `build/engine.exe`):

- `start` — initializes notebook with `initial` cards: `accession`, `program`, `shelf`.
- `leads` — returns currently open, unsearched leads from the 14-lead graph.
- `search` (`id`) — unlocks a lead's cards (`security`, `panel`, `alley`, `coat-rack`, `roster`, `runner`, `runner-tip`, `maintenance`, `annex`, `crate-11`, `press`, `clerk`, `archive`, `donor`).
- `cards` / `inspect` (`id`) — lists and reads collected exhibits (19 total cards in `case/empty-plinth.json`).
- `context` / `commit` — runs staged witness interviews:
  - **Witnesses:** `arthur` (Arthur Bell), `june` (June Bell), `sato` (Mina Sato).
  - **Modes:** `reconstruct` (`arthur` only), `ask` (freeform question up to 500 bytes, optional `--show` cards), `question`, `confront` (`arthur` + required `slot` contradicted by presented cards), `reply` (`sato` only, requires `handoff` + `bulletin`).
  - **Stances:** `press`, `reassure`, `cite-policy`.
  - **Validation:** Blood rejects invalid slots, uncollected exhibits, impossible combinations (`1844-operator === "Arthur"` while `1844-arthur` is neither `"panel"` nor `"unknown"`), premature contradictions (e.g., confronting `1844-operator` without **both** `panel` and `alley`), unavailable tactics, and June access before `apprentice-key` or `ask-june`.
- `rewind` (`id`) — starts an optional **second interview pass** (pass 2) once per witness after pass 1. Speculative placements reset for pass 2; collected exhibits, signed statements, accepted promises, and the full pass-1 transcript remain preserved for side-by-side comparison. Blocked permanently once a witness is in `state.signed` (including `june` after `accept`).
- `accept` / `decline` — resolves June's confidentiality offer (`state.offered`). `accept` sets `state.protected = true`, adds `june` to `state.signed`, adds `correction` card, and **permanently bars** filing `public-june`. `decline` leaves the independent `runner` corroboration path open.
- `preview` / `file` (`findings[]`) — generates report truth directly from Blood templates:
  - Findings: `recovery` (`physically verified`), `door` (`documented`), `public-june` (`corroborated`), `custody` (`documented`), `motive` (`corroborated`).
  - Separate `signed admission` lines appear when `sato-admission` or `arthur-admission` tips are recorded (provenance only — never outranking physical proof).
  - `private_note` renders June's confidential signed correction when `state.protected && correction`.
  - Filing is deliberate and partial-allowed (e.g., recovery-only leaves `door`, `custody`, and `motive` unresolved). Filing an unverified finding or `public-june` under `state.protected` must be rejected cleanly with Blood's error message.

### What live Minico owns (`cli/minico.mjs`)
- Calls `MINICO_BASE_URL` (default `http://127.0.0.1:8080/completion`) using structured `json_schema`, `temperature: 0`, `seed: 42`, `stop: ["<|im_end|>"]`, `<think></think>\n` assistant prefix, and bounded `n_predict` (350).
- Returns `{ option, placements, answer }`, validated through Blood `commit`.
- Preserve the CLI's entity-disclosure filter (`filterAnswer` in `cli/play.mjs`): suppress spoken lines that leak unrevealed `june`, `coat rack` / `coffee urn` / `halvorsen`, `s-441` / `crate #11`, or `donor pressure` / `sponsorship terms` / `unpaid night cleaners` before established in visible evidence/context. If suppressed, display a neutral fallback noting no usable spoken answer was recorded while preserving the validated tactic/board commitment.
- Preserve the single automatic retry on Blood's `impossible combination` error with clarification feedback.
- Show clear live request progress and allow deterministic evidence tasks (`leads`, `search`, `inspect`, `board`, `compare`, `preview`) while Minico responds. Provide a single manual retry on error.
- **When Minico is unavailable or times out:** never fabricate, simulate, or cache a fake witness admission or placement. Record nothing, surface a clear non-blocking status notice, and keep the documentary investigation and filing flow 100% playable.

---

## Visual Direction — Photoreal Civic Hall

**Mood:** Restraint, daylight institutional weight, quiet procedural exactness. Think municipal compliance office / morning press-room threshold inside a 1920s–1970s brick-and-oak civic hall — *Spotlight* / *Zodiac* / *Anatomy of a Fall* discipline, never noir pulp, neon cyber, dusty horror, or gamey glowing outlines.

**Visual rule — ZERO baked evidence text:**
- **Never bake readable case text, numbers, timestamps, names, receipts, signatures, crate IDs, accession numbers, or ledger entries into 3D textures.**
- All paper cards, forms, custody slips, tablet playback frames, sticky labels, wall clocks, and plaques in 3D must use non-readable paper grain, subtle blurred/abstract ruling lines, blank fields, or unnumbered brushed bezels.
- **Every word of evidence, timestamp, label, claim, quote, badge, and report line renders in crisp, accessible HTML.**

This keeps text razor-sharp at every DPI/zoom level, supports dynamic pass-1/pass-2 state, ensures localization and screen-reader accessibility, and guarantees zero mismatch between 3D props and Blood truth.

---

## Composition & Camera Framing

Build a **single fixed-camera interrogation / compliance desk** occupying roughly the bottom-right and center-foreground two-thirds of the viewport, leaving calm, lower-contrast architectural negative space (left third and upper margin) so HTML evidence cards, witness replies, the reconstruction board, and report preview can sit cleanly without fighting busy geometry.

- **Perspective & Player Presence (First-Person Mara Vale):** The player **is** city compliance investigator **Mara Vale** (40s) in **first-person**, seated on the near side of the desk—**off-camera** with no rendered player face, torso, or floating arms. Mara's physical presence is conveyed through the investigator's props immediately inside the lower frame (notebook edge, clipboard, field tablet, evidence tray). Camera sits at seated eye-level slightly angled three-quarter pitch (~18°–24° downward elevation in `establishing`, pitched slightly lower to ~10°–14° in `witness`, using a 45–52 mm full-frame equivalent FOV ~28°–33° vertical) so both the flat desk props and the seated witness's face, posture, and hands read naturally without wide-angle distortion.
- **Foreground (sharp focus, crisp materiality):**
  - Edge of a dark varnished oak/mahogany compliance desk with beveled bullnose molding, faint edge wear, and inlaid dark muted-green/slate leather blotter.
  - Purposeful arranged prop clusters mapped 1:1 to game actions (see Interaction & Camera Anchors).
- **Midground (hero seated witness across the desk):**
  - **Arthur Bell** occupies the bentwood/oak interview chair opposite Mara as the **default hero seated figure** in the establishing shot—never an empty chair on initial load. His face, shoulders, and **hands resting squarely on or steadying the coffee mug near the desk edge** frame cleanly above the top edge of the blotter and reconstruction mat.
  - When the player switches active interview focus to **June Bell** (once unlocked via `apprentice-key` or `ask-june`) or **Mina Sato**, the single seated witness slot swaps smoothly (cross-fade / subtle camera re-frame—never simultaneous multi-character crowd staging, never teleport pops). An empty chair renders **only** as an intentional transitional/cleared state if the user explicitly deselects the active witness.
  - Credenza edge or muted corkboard/frosted-glass office partition hint behind the chair, completely unlettered (keeping the *CONTRACT RENEWAL* pink slip purely as an unreadable pastel paper-corner visual cue if shown, with real wording strictly in HTML).
- **Background (shallow depth-of-field civic hall depth cues):**
  - Tall arched civic hall window frame casting warm morning sun shafts onto plaster wall panels and a hint of pale terrazzo floor.
  - Softly defocused hint of a hallway threshold — no navigable geometry, no distant crowds, no open-world modeling beyond the camera frustum.
- **Aspect & Safe Margins:**
  - Compose for `16:9` primary (1920×1080) with clean framing tolerance down to `1280×720` and `4:3`, keeping the witness head/eyes comfortably in the upper-right-center third (`x: 52%–76%`, `y: 16%–46%`) and key hands/desk props in the lower-center safe band (`x: 16%–86%`, `y: 44%–88%`) so the left-side HTML evidence/interview drawer never cuts across the witness's face or hands.
  - Include an explicit mobile portrait crop (`390×844`–`430×932`) framing head-to-hands cleanly in the top `34–40vh` viewport above the scrollable HTML sheet.

---

## Lighting

Create photoreal **morning civic hall lighting** blending cool institutional fluorescent neutrality with warm centennial daylight:

1. **Key Light — Tall Arched Window Daylight (warm morning, ~5200–5600 K):**
   - Broad directional/area raking light from camera-left-rear (`~35°–45°` azimuth off the desk axis, `~22°–30°` elevation) producing soft long shadows across paper edges, brass clips, and the mug handle, plus crisp micro-highlights on the oak bevel and tablet glass.
   - Subtle window mullion gobo pattern across the back plaster/terrazzo (softly feathered, never distracting beneath HTML text).
2. **Cool Ambient Fill — Civic Hall Overcast / Overhead Linear Fluorescent (~6200–6500 K):**
   - Restrained bounce from camera-right/above to hold legible detail in leather blotter, dark wool/folder edges, and chair slats without crushing blacks or washing out shadow depth.
3. **Practical Accent — Brushed Brass Banker's / Compliance Desk Lamp (~3200–3600 K):**
   - Subtle low-intensity warm pool centered over the **reconstruction board mat / active exhibit slot**, gently grazing the witness's forearms and mug rim without harsh horror under-lighting — never dramatic spotlight theatrics.
   - Soft inner diffuser glow; zero bloom halo blowout.
4. **Witness Key/Rim Separation (subtle, photographic):**
   - Ensure the window key softly wraps one cheekbone and shoulder edge while cool civic fill maintains honest skin-tone detail (subtle subsurface scatter feel via calibrated roughness + warm terminator tint — never waxy/plastic skin or dramatic interrogation-lamp interrogation clichés). Never shift lighting mood to look "sinister" or "guilty" based on Blood/Minico state.
5. **Offline Bake & Runtime Strategy (Baku / Blender → Three.js):**
   - Bake diffuse GI, ambient occlusion, and indirect bounce lighting for the **static desk and room shell** into lightmaps/AO maps in **Baku / Blender offline** (and HDRI environment PMREM for specular reflections on eyes, brass, and glass). Do **not** bake witness shadows into the desk lightmap so Arthur, June, and Sato swap cleanly with live shadows.
   - At runtime in Three.js, pair the baked static lighting with **one** shadow-casting directional key light (tight orthographic frustum fitted to the desk + seated upper torso, PCFSoftShadowMap 2048×2048 desktop / 1024×1024 mobile) plus one non-shadow-casting practical fill and environment PMREM.
   - **Color pipeline:** Linear workflow, `ACESFilmicToneMapping` (tuned exposure ~0.95–1.05), subtle sRGB output, minimal or disabled post-processing bloom/vignette so HTML text contrast remains dominant and GPU frame times stay low. No film grain noise over UI.

---

## Materials (PBR Specification)

All materials use physically plausible metal/roughness PBR (`baseColor`, `normal`, packed `ORM` = AO / Roughness / Metalness). Target grounded tactile imperfections — zero plastic gloss, zero grunge overkill.

| Surface / Prop | Base Color / Albedo | Roughness | Metalness | Detail Notes |
|---|---|---|---|---|
| **Desk Top (Varnished Oak / Mahogany)** | Deep amber-brown wood grain, faint sun fade along blotter rim | `0.34–0.58` (polish worn smoother at wrists) | `0.0` | Fine pore normal map, subtle micro-scratches along front edge |
| **Desk Blotter (Slate / Muted Forest Leather)** | Desaturated `#26302B` or `#282C30` | `0.62–0.78` | `0.0` | Pressed perimeter blind-deboss border, subtle sheen break under palm area |
| **Brushed Brass (Lamp, Clips, Binder Rings, Plunger Bezel Trim)** | Aged warm brass `#A68B56` | `0.24–0.42` | `1.0` | Directional brushed anisotropy feel via normal/roughness streaks, light patina in recesses |
| **Recessed Override Housing (Brushed Steel + Red Plunger)** | Cool steel `#8E9398`; matte signal red plunger `#8C2D27` | Steel `0.28–0.42`; plunger `0.48–0.65` | Steel `1.0`; plunger `0.0` | Small bench-sample physical prop echoing the stiff spring-return corridor switch — zero engraved numbers |
| **Manila Folders & Custody Envelope** | Warm muted buff `#C8B58A` | `0.80–0.92` | `0.0` | Slight fiber speckle, soft creased fold normals, string-and-washer tie fastener (no readable ink) |
| **Cotton / Rag Paper Cards & Carbon Sheets** | Off-white `#DFDBD0`, pale yellow carbon `#D9C98E`, pale pink pending-form hint `#CFB0AB` | `0.82–0.95` | `0.0` | Blank/greebled micro-rule lines only; **zero readable text**; slight deckle/curl at corners |
| **Field Tablet (Muted Slate Glass)** | Dark charcoal bezel, low-reflectivity glass `#14181A` | Glass `0.06–0.14`; bezel `0.42–0.55` | Bezel `0.2–0.8` | Subtle sky/window reflection; displays abstract non-readable dark standby surface (actual synced timeline/frames render in crisp HTML) |
| **Ceramic Coffee Mug** | Off-white institutional glaze `#D8D4C9`, subtle tea ring inside | `0.14–0.24` | `0.0` | Positioned directly in front of Arthur's hands when Arthur is seated so he can realistically steady it with both hands |
| **Skin (Witnesses — Arthur / June / Sato)** | Natural unretouched mid-to-light skin tones with age-appropriate undertone, freckling, subtle knuckle/under-eye redness | `0.42–0.62` (slightly oilier T-zone, matte cheeks/ears) | `0.0` | Subtle subsurface/transmission hint (or baked thickness map if shader-budget permits), pores & fine creases in normal map; zero plastic sheen |
| **Eyes (Cornea + Iris)** | Grounded dark/hazel/slate natural irises, muted sclera with fine corner veins | Cornea `0.03–0.06` | `0.0` | Clear crisp corneal highlight from window key; restrained damp meniscus line; zero cartoon gloss |
| **Fabric — Windbreaker / Cotton Polo / Canvas Apron Cuff / Pressed Blazer** | Muted civic palette: faded slate/navy windbreaker, worn hall polo, off-white stitched canvas cuff, charcoal/deep navy wool blazer | `0.78–0.94` (windbreaker nylon slightly lower `0.55–0.68`) | `0.0` | Fine weave normal map, believable seam folds at elbows/wrists, **zero readable logos or nametag text** |
| **Hair (Cards / Groom Baked Cards)** | Age-accurate salt-and-pepper / dark brown / neat black with flyaways | `0.38–0.58` | `0.0` | Alpha-tested layered hair cards with anisotropic specular tint, no helmet-shell silhouette |
| **Frosted Glass Partition / Plaster Wall** | Cool limestone plaster `#C8C4BA`; frosted glass with subtle transmission/roughness | Plaster `0.85–0.95`; glass `0.32–0.48` | `0.0` | Soft silhouette diffusion only; clean calm backdrop behind HTML panels |
| **Yellow Wire-Tie Sample & Cardboard Corner Swatch** | Signal ochre plastic tie `#C9A42B`; kraft tape swatch `#B38D4F` | Tie `0.38–0.50`; tape `0.26–0.44` | `0.0` | Non-numbered physical reference samples evoking tie S-441 and the double-yellow carton tape without text |

---

## Character Production for the Full Cast

Character realism must match the restrained photorealism of Alderbrook Civic Hall. The three interview witnesses are seated conversational anchors. The rest of the cast appears in fixed-camera story and evidence views. **Only one witness is rendered in the chair at a time**, keeping active frame cost tight and preserving the intimate compliance-interview composition.

### Casting & Representation Scope
- **Player — Mara Vale (40s, City Compliance Investigator):** First-person at the desk, with a complete character model for authored story views and reverse shots. Keep her face and body outside the desk camera. Her notebook, clipboard, and tablet establish her first-person presence.
- **Interactive 3D Seated Witnesses (3 assets, lazy-loaded per witness):**
  1. **Arthur Bell (`arthur`) — Hero Default Seated Character** (always occupies the chair in `establishing` on initial load).
  2. **June Bell (`june`) — Unlockable Seated Witness** (swappable once Blood unlocks `apprentice-key` or `ask-june`).
  3. **Mina Sato (`sato`) — Seated Witness** (swappable for `question`, `ask`, and `reply`).
- **Supporting 3D Cast:** Tom Halvorsen, the Clerk, the Reporter, Edna Reyes, Daria Kowalski, and the setup runner. Build distinct models for each. Use them only in fixed-camera authored scenes and evidence views. The donor’s office is represented by its correspondence and has no individual character in the script.

### Ready-to-Copy Reference & Asset Prompts

Use these distinct prompts for concept/turnaround sheets (**front / true side profile / 3/4 view + neutral hand close-up**, neutral overcast studio light, flat mid-gray `#808080` backdrop, orthographic/50–85 mm portrait lens, zero text/labels baked onto garments) before sculpting and look-dev in **Baku / Blender**.

#### 1. Arthur Bell — Hero Seated Witness (`witness-arthur.glb`)
> **Identity & Age:** Man in his early-to-mid 60s, working-class civic hall evening desk attendant (shift 18:00–20:00). Weathered, honest, tired face with crow's feet, deep nasolabial folds, light stubble or neatly trimmed graying hair receding naturally at the temples, muted hazel-brown eyes. Proud bearing slightly rounded at the shoulders from age and long desk shifts—grounded and dignified, never fragile caricature, never shifty villain.
> **Proportions:** Average stocky build (~176 cm equivalent scale; seated eye height ~1.22 m from floor, ~0.46 m above desk surface), broad forearms, sturdy neck, slightly heavier midsection seated naturally inside the chair.
> **Wardrobe:** Practical dark slate/navy windbreaker **zipped halfway up** over a softly faded institutional hall polo (muted grey-blue or forest-slate cotton, **no readable hall logo, no embroidered name**). Dark utility trousers visible just below the desk rim edge (simple low-poly occlusion geometry). Subtle wristwatch with worn leather band (blank/unreadable dial).
> **Hero Hands Detail:** Crucial storytelling prop—older **thick, slightly swollen knuckles**, visible tendons/veins, dry skin creases, faint joint stiffness in resting curvature. Positioned to rest naturally on the desk edge framing or **steadying the ceramic coffee mug with both hands**. Slight heel-of-right-palm rub gesture during restrained seated idle beat.
> **Expressions (neutral base + subtle morph/blend targets only):** Restrained composed baseline; guarded slight jaw set / narrowed brows (neutral defensive tension, *not* sneering guilt); brief tired eyes-lowered exhale / softening when reassured; quiet steady release (subtle chin relax) when acknowledged.
> **Turnaround Reference Sheet Request:** Produce matching orthographic **front, left/right side profile, and 3/4 seated upper-body views** plus a **macro reference of both older swollen-knuckle hands cupped around a plain off-white ceramic mug** and half-zipped windbreaker collar fold. Photoreal natural skin pores, balanced daylight, neutral `#808080` studio backdrop, zero text.

#### 2. June Bell — Daytime Apprentice (`witness-june.glb`)
> **Identity & Age:** Woman in her early-to-mid 20s, observant, steady municipal hall setup apprentice. Realistic unglamorous everyday face—light natural brows, minimal/no makeup, slight under-eye fatigue from an early morning setup shift, dark brown or chestnut hair tied back cleanly in a low practical ponytail with realistic loose flyaways, clear direct eyes. Alert, careful, young—**not guilty, not cowering, not stylized**.
> **Proportions:** Realistic slender-to-average build (~166 cm equivalent scale; seated eye height ~1.18 m from floor, ~0.42 m above desk surface), upright composed posture seated cleanly on the forward half of the chair.
> **Wardrobe (CRITICAL ACCURACY):** Standard daytime civic-hall work shirt/long-sleeve cotton top (muted light neutral grey or chambray) worn neatly under a folded/tucked plain white setup apron bib edge (optional crisp white hall apron collar/straps visible at torso), with the **standard stitched canvas apprentice cuff tab** on the wrist sleeve.
> **Story-Accuracy Constraint on Cuff:** Model the **stitched canvas cuff tab** accurately as a clean, ordinary, unnumbered utilitarian garment detail (reinforced heavy cream/ecru canvas band with visible flat-felled seam stitching, zero initials/badges/unique marks). It represents the **shared uniform cuff worn by everyone on the setup squad**—**never** highlight it with glow/rim bias, zoom onto it as a "gotcha" clue, or treat it visually as unique proof of identity.
> **Hero Hands Detail:** Capable, young working hands resting lightly folded or loosely clasped near the apron edge; subtle **faint, barely perceptible warm-red indentation on the thumb pad** (honest subtle physical detail echoing holding the stiff spring plunger—never exaggerated, never glowing). Occasional quiet thumb flex in idle.
> **Expressions (neutral base + subtle morph/blend targets only):** Careful watchful baseline (lips gently closed, level gaze); slight breath-holding shoulder stillness when questioned; direct open-eyed honesty when discussing her record; subtle calm softening/relief once heard.
> **Turnaround Reference Sheet Request:** Produce matching orthographic **front, side profile, and 3/4 seated upper-body views** plus a **macro close-up of the forearm sleeve showing the plain stitched canvas apprentice cuff tab** and a **neutral hand close-up showing natural thumb articulation**. Natural skin texture, neutral `#808080` backdrop, overcast even lighting, zero text or printed badges.

#### 3. Mina Sato — Museum Curator (`witness-sato.glb`)
> **Identity & Age:** Woman in her early-to-mid 40s, composed institutional museum curator (consistent with Mina Sato in `STORY.md`/`DESIGN.md`). Refined, exact, unhurried features—clear dark eyes, fine lines around eyes/mouth consistent with realistic 40s age (not airbrushed/de-aged), neat dark hair styled smoothly just above or tucked behind the shoulders. Posture upright, controlled, symmetrical—institutional authority without cartoon iciness or villainous glare.
> **Proportions:** Average poised build (~168 cm equivalent scale; seated eye height ~1.20 m from floor, ~0.44 m above desk surface), narrow squared shoulders, disciplined head carriage.
> **Wardrobe:** **Dark charcoal or deep obsidian tailored blazer pressed to a crisp crease** over a muted ivory/stone silk-matte crew-neck blouse (minimalist, clean institutional tailoring). Small understated brushed-metal watch or plain stud earrings—no ostentatious jewelry, no readable lapel pin or museum name badge.
> **Hero Hands Detail:** Slender, steady, manicured-but-natural 40s hands resting flat or loosely overlapped symmetrically on the table edge/folder corner. Zero nervous fiddling tropes; poise softens only slightly (hand settling flat, slight pause) during restrained defeat/concession beats.
> **Expressions (neutral base + subtle morph/blend targets only):** Cool practiced institutional baseline; *small, practiced closed-mouth smile* (polite deferral); hairline posture narrowing / micro-pause in brows (defensive composure); quiet *tired defeat* (shoulders dropping a fraction, gaze resting calmly past the folder) when directly confronted by documented truth—no melodrama, no scowl, no tears.
> **Turnaround Reference Sheet Request:** Produce matching orthographic **front, side profile, and 3/4 seated upper-body views** plus a **close-up of the pressed dark blazer shoulder/lapel seam** and **resting flat-hand reference**. Photoreal unretouched 40s skin, neutral `#808080` studio backdrop, even overcast lighting, zero text.

#### Full-Cast Models for Authored Scenes and Exhibits

Build all seven supporting models alongside the three witness assets. Generate matching front, side, and three-quarter reference sheets with a hand or wardrobe detail for each. Keep their proportions and materials consistent with the main cast. The game continues to use Mara's first-person camera at the desk. Render her model in the opening or closing composition and authored reverse shots.

| Asset | Reference and modeling prompt | In-game placement |
|---|---|---|
| `character-mara.glb` | Mara Vale, city compliance investigator in her 40s. Practical dark wool coat over restrained office clothes, with a collar and sleeves that crease naturally when she leans over a document. Calm, attentive gaze. Model hands that can hold a small notebook, turn a page, and carry the accession card. | Authored alcove introduction, interview reverse shot, and public filing image. |
| `character-tom.glb` | Tom Halvorsen in his 50s, Arthur's brother-in-law. Heavy outdoor jacket, practical trousers, reading glasses sitting low on the nose. Give him the bent posture of someone reading a shipping label at a van's tailgate. Build relaxed hands and a carton grip. | Exterior camera reconstruction alongside Arthur. Reuse the same model if he appears at the ceremony. |
| `character-clerk.glb` | Civic hall clerk in his 60s. Dry municipal tailoring, subdued ribboned lanyard, careful forward posture. Model hands sized and posed to steady a custody envelope and inspect a seal. No readable badge texture. | Custody-slip exhibit and podium opening. |
| `character-reporter.glb` | Local reporter in their 30s. Everyday press-day clothing, practical outer layer, plain lanyard, compact notebook or phone. Alert listening posture and a neutral note-taking hand pose. | Press bulletin exhibit and the public report audience. |
| `character-edna.glb` | Edna Reyes, the hall's night caretaker in 1976. Age and facial design are open. Ground her clothing, hair, work shoes and durable cardigan or work shirt in 1976 reference. Show a person taking time to speak for the record with a quiet, direct expression. | A clearly framed period reconstruction when the reel and transcript have been found. Keep her out of present-day footage. An illustrative image of Edna carries no evidentiary weight. |
| `character-daria.glb` | Daria Kowalski, municipal facilities technician. Present-day durable work jacket and trousers, practical shoes, worn fabric at the elbows, and a small inspection flashlight. Model a natural grip for handling work-order paperwork or checking a crate tag. | Optional fixed-camera reconstruction of the leak transfer, available after discovering the work order. A reconstruction illustrates documented facts and cannot add a clue. |
| `character-runner.glb` | The setup runner. Practical daytime setup outfit with the same unmarked apprentice cuff design as June, neutral working posture, and a two-hand pose for moving aprons. Give them a distinct face and silhouette. | Runner-account exhibit after the player obtains the independent statement. Their cuff is shared uniform trim. |

Give the seven supporting characters clean metric-scale source meshes, full body proportions, and poseable rigs for fixed-camera staging. Use two or three authored poses per character before adding motion. For supporting characters target `15,000–24,000` triangles, `≤ 55` bones, a `1024²`–`2048²` texture atlas and `≤ 3 MB` per compressed GLB. Include a matching WebP still for any view that uses a supporting character. Defer crowd and locomotion rigs.

Lazy-load supporting assets only when their authored exhibit or scene is opened. Budget and test any shot combining Arthur and Tom separately from the single-witness desk view. Keep uncollected exhibit scenes unavailable, and present reconstructions as reconstructions. Minico's live interview surface still belongs to Arthur, June, and Sato. Supporting cast appearances use authored dialogue or exhibit descriptions.

### Staging, Rigs, Scale, Gaze & Animation Priority

- **Shared Seat Anchor & Scale Calibration:**
  - Metric units (`1 unit = 1 m`), real-world scale. Desk height `0.76 m` (standard civic oak desk), chair seat height `0.45 m`, seated hip anchor centered cleanly at `witness_seat_anchor` facing directly toward the investigator side (`+Z` toward Mara's camera seat).
  - Use a shared **standard seated-torso rig convention** across all three witnesses (root anchored at seat center; hips/spine/chest/neck/head + shoulders/upperArm/forearm/wrist/fingers; **no leg IK locomotion rig needed**—simple seated upper-thigh/knee mesh stays tucked cleanly behind the desk modesty panel).
- **Gaze & Eye Contact:**
  - Lightweight procedural eye/head look-at (`head` clamped `±18°` yaw / `±10°` pitch, eyes `±10°` yaw / `±6°` pitch) gently oriented toward Mara's active camera anchor (`witness` / `establishing`), softly glancing down toward the desk prop during `board`, `timeline`, or `report` focus anchors. Natural blink interval (`3.5–6.5 s` randomized, double-blink rare).
- **Animation Priority (Restrained Seated Performance Only — ZERO Walking / ZERO Lip-Sync):**
  1. **P0 — Base Seated Breathing & Micro-Weight Idle:** Subtle chest/ribcage rise, micro-head stabilization, organic blinking (`24–30 fps` baked loop or subtle bone-driven curve).
  2. **P1 — Character-Specific Signature Stillness:**
     - Arthur: two-handed mug steadiness + occasional subtle right-palm/knuckle ease.
     - June: neatly poised hands + rare quiet thumb flex / calm breath exhale.
     - Sato: symmetrical composed stillness + hairline shoulder narrowing.
  3. **P2 — Subtle Emotional Beat Targets (morph/blendshapes + minor torso offset, 300–600 ms eased):**
     - Neutral / attentive baseline
     - Guarded / listening (minimal brow knit, slight stillness)
     - Polite / reassuring deferral (small practiced softness)
     - Quiet concession / tired release (subtle shoulder drop, eyes momentarily lowering to desk papers)
  4. **Explicitly Deferred / Excluded:** No phoneme lip-sync, no jaw-flapping audio sync, no standing/walking transitions, no dramatic pointing/desk-slamming theatrics. Spoken Minico text renders crisply in the HTML interview panel.

### State-Driven Control (Truth-Safe, Non-Spoiling)
Blood and Minico **solely** drive character visibility, selection, and subdued pose/expression beats:
- **Presence & Unlocking:** Arthur is seated by default (`establishing`). Switching to **June** is disabled until Blood permits access (`apprentice-key` or `ask-june`). Switching to **Sato** opens her dossier/chair slot at any time consistent with Blood.
- **No Guilt Cueing / No Clue Leakage:**
  - **Never** assign sneaky glances, sweating, trembling, red-tinted shadows, harsh rim lights, or suspicious idle tells to indicate who lied, who signed, or who held the switch.
  - **Never** trigger a visual "tell" before the player collects the supporting exhibit in Blood (for example, June's cuff stays visually ordinary regardless of `panel` ownership; Sato stays composed until a documented confrontation/admission occurs in Blood state).
  - Map subdued emotional beat triggers **only** to validated Blood state flags / `commit` outcomes (e.g., `reassure` vs `press` posture settle, `state.offered` pending calm expectation, `signed` quiet release/tired stillness) — **never** to unverified Minico prose or hidden case truth.

### Character Asset Budgets (glTF 2.0)

Each witness is exported as a **separate lazy-loaded `.glb`** (`witness-arthur.glb`, `witness-june.glb`, `witness-sato.glb`) sharing the desk's lighting/PMREM and seat anchor. **Only one witness renders at a time.**

| Budget Category | Per-Witness Desktop (`LOD0`) | Per-Witness Mobile (`LOD1`) | Notes |
|---|---|---|---|
| **Triangles (seated upper body + head + hands + hair cards)** | `24,000–34,000` tris | `12,000–18,000` tris | Hero hand detail gets extra allocation for Arthur's knuckles & June's cuff; legs culled/simplified behind desk |
| **Skin / Rig Bones** | `≤ 58` bones | `≤ 42` bones | Upper body + neck/head/eyes + clean finger chains (no unused facial jaw/tongue bloat) |
| **Blendshapes / Morph Targets** | `≤ 12` targets | `≤ 6` targets | Blink L/R + 4–6 subtle brow/eye/mouth/shoulder-adjacent emotional beats only (no 52 ARKit lip-sync set) |
| **Draw Calls (single active witness)** | `≤ 6` | `≤ 4` | Atlas materials: Head/Eyes, Hands/Cuff/Skin, Torso/Wardrobe, Hair Cards |
| **Textures (packed ORM + Normal + Albedo)** | Head/Skin `2048²`; Wardrobe `2048²`; Hair/Eyes `1024²` | Max `1024²` per sheet | KTX2/BasisU or WebP; linear ORM/normal, sRGB albedo |
| **Compressed `.glb` Size** | `≤ 4.5 MB` per witness | `≤ 2.2 MB` per witness | Meshopt/Draco compressed; Arthur preloaded with desk, June & Sato lazy-loaded on unlock/hover |
| **Portrait Fallback Renders** | 3–4 matching `960×1080` / `1024²` WebP stills per witness | Shared WebP | Neutral baseline + subtle alternate beat (e.g. guarded / tired concession) from identical `witness` camera anchor |

---

## Purposeful Desk Props & Asset Budgets

Every single prop on the desk must earn its place by linking directly to a gameplay loop or story truth in *The Empty Plinth*. **No decorative filler** (no random plants, stacks of unrelated books, magnifying glass clichés, smoking ashtrays, or crime-scene tape).

### Purposeful Prop Roster (Hero Desk)
1. **Oak Compliance Desk + Leather Blotter + Brass Banker's Lamp** — primary stage & framing.
2. **Evidence Card Tray (brass-rimmed walnut/oak tray)** — holds collected physical cards/tabs; opens the **HTML Evidence Cards & Inspect** view (`cards`, `inspect`).
3. **Three-Slot Reconstruction Board Mat** — flat leather/linen-ruled mat divided visually into **3 rows × 3 columns** (no baked labels!) representing `18:42:00`, `18:44:30`, `18:46:00` × `Arthur`, `Carton`, `Operator`. Holds removable **physical blank pawns/tokens** (plain dark wood, brass ring, muted slate disc) synchronized to Blood's board state. Opens/focuses the **HTML Reconstruction & Confront** controls.
4. **Witness Dossier Folder + Hero Seated Witness Anchor** — manila folder stack & seat anchor occupied by **Arthur Bell** by default (swappable to **June Bell** once unlocked, or **Mina Sato**); drives active witness selection, stance (`press`, `reassure`, `cite-policy`), `ask` input, and June's `accept`/`decline` bargain.
5. **Two-Pass Comparison Folio (split open binder with brass clasp)** — visually signals pass 1 vs optional pass 2 (`rewind` / `compare`); right tab visually locks when a witness signs or accepts a privacy promise.
6. **Leads Index Box (tabbed archival card box)** — maps to the 14 open/completed leads (`leads`, `search`).
7. **Investigator Field Tablet** — maps to synchronized footage/timeline cards (`door`, `panel`, `alley`, `apprentice-key` timing overlays — HTML renders crisp timestamps and descriptions).
8. **Report Clipboard & Manila Custody Envelope** — heavy brass-clipped oak board (`preview`, `file`), visually separating public report sheet (top) and tucked private addendum slip (under-clip, visible when `state.protected`).
9. **Quiet Story-Grounding Micro-Props (non-interactive or inspect-linked):**
   - **Ceramic coffee mug** (two-handed echo of Arthur's stiff hands).
   - **Loose-leaf yellow carbon pad edge** (echo of Kowalski's work-order carbon #47 / Tom's receipt M-418 — no text).
   - **Unnumbered yellow wire-tie sample + double-yellow tape swatch strip** (echo of intact seal S-441 & urn carton verification — no numbers).
   - **Small desk-mounted spring-return red plunger reference block** (echo of the 11 m recessed override switch — subtle press/release spring animation on hover/click, linked to `panel` inspection).

### Strict Geometry, Texture & Runtime Budgets

Totals below combine the **static desk environment** plus **one active seated witness** (Arthur by default; June and Sato lazy-load individually and swap cleanly at the seat anchor).

| Budget Category | Desktop Target (WebGL2) | Mobile / Low-Power Target |
|---|---|---|
| **Static Environment Triangles** | `≤ 95,000` tris (hero desk + props ~60k; chair + room shell + window ~35k) | `≤ 50,000` tris |
| **Active Rendered Triangles (Desk + 1 Witness)** | `≤ 130,000` tris combined (`+24k–34k` active witness) | `≤ 68,000` tris combined (`+12k–18k` active witness) |
| **Draw Calls (Desk + 1 Witness)** | `≤ 50` (`≤ 44` env + `≤ 6` active witness) | `≤ 34` (`≤ 30` env + `≤ 4` active witness) |
| **Initial GLB Download (Desk + Hero Arthur)** | `≤ 14 MB` (`≤ 9.5 MB` desk + `≤ 4.5 MB` `witness-arthur.glb`) | `≤ 6.5 MB` (`≤ 4.3 MB` desk + `≤ 2.2 MB` mobile Arthur) |
| **Lazy Witness GLBs (`june`, `sato`)** | `≤ 4.5 MB` each on demand | `≤ 2.2 MB` each on demand |
| **Texture Atlases & Max Resolution** | Env hero/props: `2048²` atlases + `2048²` lightmap/AO; active witness: `2048²` head/wardrobe + `1024²` hair/eyes; PMREM HDR `512` | Max `1024²` per atlas; `1024²` lightmap |
| **Texel Density** | `~10–14 px/cm` on foreground desk props & witness hands/face; `~3–5 px/cm` on background architecture | Half foreground density |
| **GPU Texture VRAM (Desk + 1 Witness)** | `≤ 192 MB` decoded (disposing/swapping inactive witness textures on memory pressure) | `≤ 96 MB` decoded |
| **Shadow-Casting Lights** | `1` directional key (`2048²` PCFSoft, live for witness + hero desk) + baked static GI | `1` directional key (`1024²`) or baked env + simple witness shadow |
| **Frame Rate / Frame Time** | Steady `60 fps` (`≤ 16.6 ms`) on mid-range laptop GPU | Steady `30+ fps` (`≤ 33 ms`) or automatic fallback |
| **Initial Load-to-Interactive** | `≤ 2.5 s` on local/broadband (WASM + fallback frame instant; GLB streams in) | `≤ 3.5 s` (fallback image + Arthur portrait render immediately while GLB hydrates) |

---

## Interaction & Camera Anchors

Use **bounded fixed-camera anchors** — never free orbit/pan/zoom that can clip geometry or lose framing. Transitions between anchors ease smoothly (`cubic-bezier` / damped spring, `350–550 ms`) and snap instantly under `prefers-reduced-motion: reduce`.

| Anchor ID | Desk Target / Prop | Camera Behavior | Primary HTML Surface | Blood / Minico Actions |
|---|---|---|---|---|
| `establishing` | Full desk overview + seated **Arthur Bell** | Primary seated 3/4 view (default hero witness seated across the desk) | Minimal HUD + quick tabs + status strip | `leads`, `cards`, `board`, `preview`, Minico status |
| `evidence` | Evidence Card Tray | Gentle slight pitch down + slight push toward tray left | Accessible Exhibit List & Inspector | `cards`, `inspect` (shows full text, `facts` indicator, card provenance) |
| `board` | 3×3 Reconstruction Mat | Near-overhead angled reading shot over the mat (witness softly glances toward desk) | Interactive 3-Slot Reconstruction Board | `reconstruct`, `confront` (select contradicted slot + pinned cards + stance), live token sync |
| `witness` | Dossier Folder + Seated Witness | Intimate seated eye-line shot (`~10°–14°` pitch) framing face, shoulders, and resting hands (Arthur/mug, June/cuff, Sato/blazer) | Witness Interview Panel (live Minico) | Select `arthur`/`june`/`sato` (swaps seated rig/portrait), stance (`press`/`reassure`/`cite-policy`), `ask` + `--show`, `question`, `reply`, June `accept`/`decline`, retry button |
| `compare` | Two-Pass Comparison Folio | Tight framing over split open binder | Side-by-Side Pass 1 vs Pass 2 Diff | `rewind` (with pre-flight warning confirming reset/preservation rules), `compare`, lock badge when signed/protected |
| `leads` | Tabbed Leads Index Box | Crisp angled framing on index box | Leads & Search Drawer | `leads`, `search` (grouped cleanly by track: *Door & Delivery*, *Capsule Recovery*, *Custody & Motive*) |
| `timeline` | Field Tablet | Angled readable framing over tablet surface | Synchronized Timeline Reference | Linked view of `door`, `panel`, `alley`, `apprentice-key` showing exact `18:42:00` / `18:44:00–18:45:01` / `18:46:00` spans and `"what cannot be proved"` caveat |
| `report` | Report Clipboard & Envelope | Slight push onto oak clipboard + tucked envelope | Public Report Preview & Filing Modal | `preview`, `file` (selectable verified findings, proof badges, separate `signed admission` markers, `private_note`, explicit confidentiality guard) |

### Interaction rules
- **Subtle hover/focus cues:** Low-contrast warm brass edge rim, cursor change, or tiny hairline HTML anchor tag (never neon outlines, bouncing markers, or flashing waypoints).
- **Direct raycast → same route as UI button:** Clicking a 3D prop executes the exact same state action as pressing its corresponding HTML tab or keyboard shortcut.
- **Exact Board Synchronization:**
  - The 3×3 mat renders physical tokens matching Blood's current active-pass board (`1842`/`1844`/`1846` × `arthur`/`carton`/`operator`).
  - Values equal to `unknown` leave a recessed empty/ghost socket marker; contradicted slots (when player selects cards that refute them) highlight cleanly in the HTML board with the conflicting card title — never silently auto-resolved.
  - Note: presenting **both** `panel` and `alley` is required to surface the `1844-operator` contradiction; the UI must help the player pin multiple exhibits cleanly (`--show` / multi-select checkboxes) without auto-pinning answers.
- **Accessible HTML Evidence Overlay Rules:**
  - Minimum `4.5:1` text contrast (WCAG AA) across dark or light paper-styled HTML cards (preferred: crisp warm-white archival paper panels `#F6F3EC` with charcoal ink `#1D2022` and subtle `#6A655C` muted labels, or dark slate high-contrast mode respecting `prefers-color-scheme`).
  - Legible system/editorial font pairing (serif headline/quote optional, crisp sans-serif body/UI, tabular numerals `font-variant-numeric: tabular-nums` for `18:42:00`, `18:44:30`, `18:46:00`, `07:42`, `07:55`, `08:16`, `8.4 kg`, `4.1 kg`).
  - Clear visual separation between **verified Blood facts**, **witness board commitments**, **unverified Minico dialogue** (explicitly labeled as interview dialogue or `"no usable spoken answer"`), and **signed admissions**.
  - Never hide a Blood rejection error behind a generic toast — render it inline right next to the action that triggered it.

---

## Keyboard, Mobile & Fallback Support

### Keyboard-first operation (zero mouse required)
- `1`–`7` (or `Alt+1`–`7`): jump camera anchor & open corresponding HTML surface (`Leads`, `Evidence`, `Board`, `Witness`, `Compare`, `Timeline`, `Report`). `Esc` or `0`: return to `establishing` / close drawer.
- `Tab` / `Shift+Tab`: full logical focus order through anchor tabs, exhibit selectors, board slots, stance radio group, `ask` input, and report checkboxes.
- Visible `:focus-visible` ring synced subtly with 3D prop hover highlight so keyboard users feel the desk respond.
- Focus trapping inside modal confirmation dialogs (`rewind` confirmation, June `accept`/`decline`, final `file` action), returning focus cleanly to the triggering control on close.
- Screen-reader support: `aria-live="polite"` for Minico status updates, new leads, and Blood rejections; `role="region"` landmarks; semantic `<table>` for the 3×3 reconstruction board and pass comparison diff; `aria-pressed` / `aria-checked` for pinned exhibit chips and findings; `aria-disabled` with explanatory text when `rewind` is locked or `public-june` is barred.

### Responsive mobile layout (`< 768px` / portrait)
- Avoid cramming floating panels over a tiny canvas. Use a **stacked split layout**: top compact viewport (`~34–40vh`) displaying the Three.js anchor (or static Baku/Blender render) with quick horizontal anchor chips, and bottom scrollable crisp HTML evidence/interview/board sheet (`~60–66vh`, expandable to full-screen).
- Touch targets `≥ 44×44 px`. Horizontal scroll-free 3×3 board (compact stacked time-slot cards `18:42:00` → `18:44:30` → `18:46:00` on narrow screens).
- Auto-downgrade to mobile texture/shadow tier or fixed-camera fallback render when `deviceMemory` / WebGL capability is low or battery/performance drops below threshold.

### Offline Fixed-Camera & Portrait Fallback Tier (First-Class, Not Broken!)
Export **matching offline renders from Baku / Blender** directly from the **exact same camera coordinates, FOV, aspect ratio, and lighting rig** as the Three.js anchors:
- **Desk/anchor fallback stills:** `fallback/establishing.webp` (**rendered with Arthur Bell seated across the desk** — plus optional `.avif`/`.jpg`, desktop `1920×1080` and mobile `960×1080` or cropped header), `fallback/evidence.webp`, `fallback/board.webp`, `fallback/compare.webp`, `fallback/leads.webp`, `fallback/timeline.webp`, `fallback/report.webp` (minimum required desk set: `establishing`, `board`, `report`).
- **Character portrait stills (matching `witness` camera anchor):**
  - `fallback/witness-arthur-neutral.webp`, `fallback/witness-arthur-guarded.webp`, `fallback/witness-arthur-released.webp`
  - `fallback/witness-june-neutral.webp`, `fallback/witness-june-open.webp` (standard shared cuff visible honestly at rest, never spotlighted)
  - `fallback/witness-sato-neutral.webp`, `fallback/witness-sato-polite.webp`, `fallback/witness-sato-concede.webp`
  - Cross-fade `200 ms` on witness/anchor switch (instant if `prefers-reduced-motion: reduce`), paired with crisp alt text (`alt="Arthur Bell seated across the compliance desk, hands resting on his ceramic coffee mug."`).
- Trigger fallback automatically on:
  - Missing/disabled WebGL2, `webglcontextlost`, shader compile failure, or GLB load timeout/error (supports graceful hybrid mode too: desk 3D live + portrait fallback if an individual lazy witness `.glb` fails to load).
  - Explicit user toggle (**"Static view"**) or `?render=static` URL parameter (also handy for automated testing and accessibility).
- Every single gameplay interaction (leads, inspect, 3×3 board, Minico interviews, pass-1/pass-2 comparison, confidentiality offer, report preview & filing) **must work identically** on the fallback tier using the exact same HTML overlays and Blood WASM engine.

---

## Explicitly Out of Scope

Do **not** include, prototype, or ask for:
- Open-world or multi-room civic hall exploration, camera walking, corridor navigation, or playable archive/basement/annex rooms.
- Sound design, ambient pipe drip audio, SFX, music, voiceover, Web Audio API, or playback of Edna Reyes's reel audio.
- Character walking/locomotion, standing transitions, **phoneme/audio lip-sync**, full 52-blendshape ARKit facial capture rigs, or dramatic cutscenes.
- Generic crowds and extra characters outside the story cast. The full named cast and the setup runner are in scope for fixed-camera scenes.
- Visual "guilt tells" (sweating, trembling, sinister lighting shifts, spotlighting June's cuff as unique proof).
- Baked readable text/numbers/signatures/logos inside any 3D texture or garment.
- Free-text command parsing replacing Blood's structured `op`/IDs, invented exhibits outside `case/empty-plinth.json`, or altered case rules.
- Fake/mocked Minico witness confessions or placements when the local LLM server is offline.
- Account systems, telemetry, multiplayer, cloud LLM keys, or external CDN runtime dependencies.

---

## Acceptance Tests

Ship the implementation only when every check below passes and is verifiable in a reproducible test run:

### 1. Engine & Truth Parity
- [ ] Blood WASM (`web/engine.mjs` + `build/engine.wasm`) passes all invariants already checked in `scripts/investigation-smoke.mjs` without altering Blood source.
- [ ] Documentary recovery-only route works end-to-end with zero Minico calls: `search maintenance` → `search annex` → `search crate-11` → `file ['recovery']` produces `physically verified` and leaves `door`, `custody`, `motive` unresolved.
- [ ] Confronting `1844-operator` with only `alley` fails cleanly with Blood's `"doesn't contradict"` message; confronting with `panel` + `alley` surfaces the contradiction.
- [ ] `reconstruct` rejects invalid slots and impossible combinations (`1844-operator: "Arthur"` + `1844-arthur: "alley"`).
- [ ] June's privacy bargain: `accept` sets `protected = true`, adds `correction`, locks June's second pass (`rewind`), blocks `file ['public-june']`, and displays `private_note` in `preview`. `decline` keeps `runner` → `file ['public-june']` viable.
- [ ] Sato's `reply` requires both `handoff` and `bulletin`; `sato-admission` renders as a separate `signed admission` marker without overriding physical proof; `motive` stays blocked until `reyes-draft` + `donor-letter` are collected.

### 2. Live Minico & Graceful Offline Mode
- [ ] Live `llama.cpp` Minico trial succeeds for `arthur`, `june`, and `sato` across `reconstruct`, `ask` (with `--show`), `question`, `confront`, and `reply`, recording p50/p95 latency in test notes.
- [ ] Entity-disclosure filter (`filterAnswer`) suppresses premature unrevealed mentions while keeping validated tactic/board state intact.
- [ ] Single automatic retry triggers on `impossible combination` and surfaces cleanly if the retry also fails.
- [ ] Turning off the Minico endpoint never hangs UI, never fabricates a witness reply or placement, displays an explicit offline notice with manual retry, and leaves all documentary leads, inspections, and filing usable.
- [ ] While Minico is generating, progress indicator is visible and deterministic evidence tasks remain interactive.

### 3. Two Preserved Interview Passes
- [ ] Pass 1 → `rewind arthur` → Pass 2 resets speculative board placements in pass 2 only, preserves collected exhibits, and renders both passes side by side in the `compare` folio with differing placements clearly highlighted.
- [ ] Second `rewind` on the same witness is rejected with Blood's message and visually disabled.
- [ ] Once `june` accepts the privacy bargain or `arthur`/`sato` signs an admission, `rewind` is disabled and blocked by Blood.

### 4. Character Production, Accuracy & Visual Audit
- [ ] **Arthur Bell** is visibly seated across the desk as the default hero witness in `establishing` (not an empty chair), with realistic 60s face, half-zipped windbreaker over faded hall polo, and swollen-knuckle hands resting on / steadying the ceramic coffee mug.
- [ ] **June Bell** unlocks and swaps cleanly into the seated anchor only after `apprentice-key` or `ask-june`, wearing the realistic **standard stitched canvas apprentice cuff tab** with **no glow, spotlighting, or unique badge** implying proof of identity.
- [ ] **Mina Sato** swaps cleanly in her pressed dark blazer with composed posture and restrained expression targets; no cartoon villain glare or dramatic guilt lighting.
- [ ] Turnarounds verify consistent faces, proportions, clothing and hands across all ten models. No readable text or logos are baked onto garments.
- [ ] Mara remains first-person during desk play and has a working model in an authored shot. Tom, the Clerk, the Reporter, Edna, Daria, and the runner each have a distinct exported model and appear in a fixed-camera scene or exhibit. No supporting display introduces an uncollected clue.
- [ ] Blood/Minico state drives presence, selection, and subdued pose/expression beats **without cueing guilt** or exposing uncollected clues before Blood unlocks them.
- [ ] No lip-sync or walking animations ship; restrained seated breathing, blinks, and micro-beats run cleanly with natural gaze clamping.
- [ ] Close-up inspection of every anchor confirms **zero readable baked evidence text, timestamps, names, crate IDs, or signatures** anywhere in 3D textures.
- [ ] Photoreal lighting check: warm morning window key, cool civic fill, restrained practical brass lamp, live witness shadow cleanly decoupled from baked static desk lightmap, linear → ACES Filmic, no blown highlights under HTML overlays, no gamey neon outlines.
- [ ] Every desk prop maps cleanly to a story function or gameplay anchor; zero filler clutter.
- [ ] Visual parity check between live Three.js render and offline Baku/Blender fallback stills + character portraits confirms aligned camera framing, proportions, and lighting.

### 5. Budgets, Performance & Fallback
- [ ] Measured GLB sizes, static + active-witness triangle counts, draw calls, bone/blendshape counts, texture dimensions, and VRAM stay within the desktop and mobile budgets above.
- [ ] Smooth `60 fps` desktop (`≤ 16.6 ms` median frame) and `30+ fps` mobile or automatic fallback switch.
- [ ] `?render=static` and simulated `webglcontextlost` immediately present the Baku/Blender fallback stills + matching character portraits with full HTML evidence, board, interview, and filing parity.
- [ ] Failed lazy load of an individual witness `.glb` cleanly degrades to that witness's portrait fallback without breaking the live desk or Blood state.

### 6. Accessibility, Keyboard & Mobile
- [ ] Full playthrough (recovery route + Arthur/June/Sato inspection + filing) completed using **keyboard only** (`Tab`, `Enter`/`Space`, `1`–`7`, `Esc`).
- [ ] WCAG AA `≥ 4.5:1` contrast verified across all HTML evidence cards, board slots, buttons, muted timestamps, and inline error notices.
- [ ] `prefers-reduced-motion: reduce` disables camera easing and uses instant anchor cuts.
- [ ] `aria-live` announces Minico state changes, Blood validation errors, and newly unlocked leads; reconstruction board and pass comparison use semantic table/heading markup.
- [ ] Mobile viewport (`390×844`) shows zero horizontal overflow, readable tabular timestamps, `≥ 44 px` touch targets, and unobstructed access to every game control.

---

## Deliverable Structure

Hand off:
1. **Character turnaround and detail references** for all ten characters, including seated views and hand/cuff/blazer close-ups for the active witnesses.
2. **Baku / Blender source scenes** for the desk, the three seated rigs, and the seven poseable supporting models. Use the shared metric scale and named camera anchors. Bake the room lighting independently of the characters.
3. **Exported runtime assets** for the desk, the three witness GLBs with desktop/mobile LODs, the seven `character-*.glb` assets, and corresponding fallback stills and portraits.
4. **Three.js + accessible HTML web app** wired directly to `web/engine.mjs` (`build/engine.wasm`), `case/empty-plinth.json`, and `cli/minico.mjs` logic — zero duplicate rule engines.
5. **Asset & performance report** (static + per-witness triangle counts, bone/blendshape counts, draw calls, GLB sizes, VRAM, desktop/mobile frame times, p50/p95 Minico latency if tested live, and pass/fail checklist against the Acceptance Tests above).
