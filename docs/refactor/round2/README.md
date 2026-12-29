# Round 2: product design rules polish

The existing archival case-notebook design, real 3D game and Blood rules remain the design boundary. The complete official product-design-rules directory was installed locally from https://github.com/smmd999/product-design-rules alongside the four existing skill bundles. No automatic remote update or global settings were enabled. Reference imagery remains a design reference, not a product asset.

The independent review studied all 25 annotated avoid examples and 18 positive references, the complete skill/rules/notes and the actual prior mobile and desktop screens. Existing Inter Variable and Newsreader Variable are intentionally retained (UI and reading text respectively), along with Phosphor and dither portraits. The round aims at a more coherent flat hierarchy rather than a generic SaaS redesign, and deliberately avoids nonfunctional visual clutter, gratuitous cards, backdrop blur and continuous UI motion.

Swarm roles: interview/composer; shell/HUD/navigation; desk/cast; evidence/leads/board; reports/compare/timeline; independent QA. Root owns integration, shared constraints, confirmation/feedback, keyboard routing and final verification. Per-surface notes accompany the final archive.

## Implemented scope
- Compact 3×3 desktop nav, horizontal touch nav, expansion on every phone route, short-height sheet correction, unified status/retry HUD.
- Document-first evidence register with stepper and disclosure; clearer lead verification and discovery; reconstruction progress and sticky actions.
- Unified interview composer, actual operation feedback, UTF-8 limit, attached-evidence feedback, accepted testimony and rare offer motion only.
- Expandable Desk progress and authorized-data Cast inspector, direct witness/exhibit navigation, explicit 3D control.
- Report eligibility and sticky actions, honest chronological comparisons and evidence timeline, preserved privacy/history; actionable confirmations and toast feedback.
- Global shortcut respects inputs, dialogs, composing and handled events. No new runtime dependencies or engine/asset changes.

Integrated TypeScript, 90/90 Vitest and production build pass. First complete browser sweep visited 36 route/viewport combinations (320×568, 390×844, 1600×900, 800×450 compact-size proxy), no page errors or horizontal overflow. Targeted browser interactions passed document navigation, locked witness, Unicode input feedback, report dock, focus and overlay spacing. A visual correction increased short-phone notebook height; final repeat checks are delivered separately. Normal recorded testimony produces two finite animations (recorded and ink treatment); reduced motion produces none. See motion.json. Real Minico is not online; browser dialogue uses deterministic intercepted QA input.

One additional startup experiment was rejected after actual interleaved browser measurements. Faster first paint was outweighed by slower document readiness and more long tasks on the tested slow link. Read startup-experiment/README.md and raw.json. Previous independently measured runtime wins remain intact; no new whole-app multiplier claimed.
