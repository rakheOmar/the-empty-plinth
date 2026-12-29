# Notebook UI: untangling and final polish

The Empty Plinth is an archival investigation, not a dashboard. The paper ledger, Newsreader reading face, Inter controls, original dithered portraits, proof/statement distinctions, and existing Blood/Minico contract remain intact. This pass is refinement, not a redesign. No animation dependency, simulation, fake testimony, or avatar optimization was added.

## Cleaner responsibility

- Navigation has one ordered descriptor containing route, visible label, title, and explicit keyboard shortcut. The old route list and title lookup are derived from it, not independently authored.
- Witness names derive from the cast roster. Desk uses the actual seated witness and accurate fixed/live scene instructions; the authored three-step introduction stays independent.
- Reconstruction time and subject metadata is shared by the Board, Compare, and composer. The precise 18:44:30 anchor and compact 18:44 label are intentionally distinct. Compare names Arthur's reconstruction while preserving the selected witness's second-pass action.
- Timeline chronology no longer parses UI copy. Each clue has a numeric chronological key computed using evening or following-morning time. Equal timestamps remain stable.
- Lead presentation is one map combining group, spoiler-safe title, deduction prompt/answers, and bypass label. One validator handles both fixed answers and evidence-dependent answers. Existing puzzle rules, options, and Blood authority remain unchanged.
- InterviewComposer is independent of the testimony read view, with no unused input ref. Board's redundant interview-busy prop is removed. ReportDocument is shared between current draft/record and explicitly historical record; the report action controls live in the notebook's existing dock, not among findings.
- Legacy styles were checked against actual TS/TSX class names, template-literal classes, and imperative stage classList usage. 82 unreachable selectors were removed; three superseded fixed composer rules were removed and the computed static composer layout has one owner. Unused animation definitions were pruned. The old versus new total stylesheet source is 5,220 versus 4,795 lines, including added working states and motion. This is maintainability, not a measured page-speed claim.

## Four applied skill bundles

| Bundle | Applied judgment |
| --- | --- |
| AIforUI improve-animations / choreograph | One moving object per event; no stagger on repeated route switches, long transcript histories, cast lists, or tables; no dependence on animation completion for input or data. |
| Impeccable (polish, animate, craft floor) | Operate/read mode inside a distinct physical archive experience. Prioritize visible actionable results, accessible labels, touch targets, truthful mode/status copy, and recovery; preserve the incumbent palette, spacing hierarchy, and typography. Read DESIGN.md and the local skill references. |
| Transitions.dev / transitions-polish | Use shared 150/250ms and ease-out material tokens. Origin-aware Radix surfaces open at 0.97, close at 0.99; existing confirmation dialog keeps its asymmetric 250/150ms. Composer press feedback is small, local, and reversible. No wholesale transition library copied into the game. |
| Beautiful UI | Reviewed the stored 37-component official registry, including button, segmented-control, records-table, loading-state, thinking-state, and chat-composer patterns. Existing shadcn/Radix gives the needed accessibility and visual fit; apply predictable action groups, quiet status, scanable records, and a stable action dock rather than copy an incompatible widget or add dependencies. |

## Per-view polish

- **Desk:** actionable Check leads and Talk to the current witness above the long opening and progress ledger. First-run paper moves once per authored beat; fixed view does not promise clickable scenery.
- **Leads:** preserve the discovery slip as the meaningful arrival; no stagger across search choices. Shared gate answers keep bypasses and errors predictable.
- **Evidence:** retain brief opacity change on document selection and grounded record notes. No expensive animated shadows or blur.
- **Board:** shared labels and exact anchors, unchanged reconstruction/challenge semantics, no motion that delays entering or selecting a slot.
- **Interview:** documentary record and composer remain separate. Only a newly accepted turn in the same active witness record receives a 150ms opacity + 4px move. Old history does not re-enter on witness/route changes. Pending dots pause when the notebook is collapsed; reduced motion removes movement. Exhibit and mode popovers share anchored 250ms open / 150ms close. Raw buttons have local press feedback.
- **Compare:** Arthur-specific headline and direct Open reconstruction board path when empty. Selected witness's second-pass action remains explicit.
- **Timeline:** direct Check leads path when empty and chronological ordering independent of time label prose.
- **Report:** footer action dock keeps Preview/File reachable while scrolling findings on narrow screens. A previously filed document is an explicitly historical closed disclosure, not a current draft. Filing stamp animates only on an actual false-to-true filing while this view is mounted, not revisiting a filed record.
- **Cast:** live render mode and fixed view instructions differ accurately; selection remains direct without animation on ten-item lists.
- **Shell:** narrow navigation keeps scrollable tabs, with subtle left/right overflow shadows, immediate keyboard focus, no overlapping overlay/view animation. Selection text is warm and legible. Existing panel movement and inert behavior remain.

## Motion budget and QA

| Event | Lead element | Duration | Treatment |
| --- | --- | --- | --- |
| Intro step | Paper sheet | 250ms | opacity and 8px rise; controls are immediately available |
| Newly accepted testimony | Just the appended entry | 150ms | opacity and 4px rise |
| Discovery | New slip | 250ms | opacity and 4px rise |
| Popover | One anchored surface | 250/150ms | opacity and small scale from Radix's origin |
| Filing | Stamp | existing 200ms | deliberate result, not repeated navigation |
| Composer press | Actual button only | 150ms | subtle transform and color |
| Keyboard route or list selection | No added moving element | 0ms extra | content available immediately |

Reduced-motion styles remove movement and loops without hiding state. No continuous effects are added to idle routes. Actual motion smoothness, screenshot parity, layout, interaction accessibility, keyboard navigation, slow/missing/error states, and desktop/mobile dimensions need the root's production Chromium QA. The preceding review was grounded in actual baseline 390px and 1440px screenshots supplied by sibling reviewer; final screenshots and regression tests are root integration checks, not claims yet. New metadata assertions cover all stable routes/shortcuts, nine board slots, precise time labels, witness names, timeline order, and all lead group/gate definitions.
