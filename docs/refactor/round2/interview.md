# Interview notebook, second design pass

## Design decisions

The earlier desktop and 390px screenshots showed four independently outlined controls in the composer, with repeated borders and a zero badge. The revised dock uses one quiet warm-paper surface, concentric 12/8px radii, borderless sibling selectors, a consistent weight of functional icons and a distinct archival-green keycap send button. The control row preserves Mode, Stance and Exhibits labels (including at phone widths), rather than copying an icon-only prompt bar. A fixed attachment column prevents the count changing the positions of the selectors. The count appears only when exhibits really are attached; the plus icon represents adding a record, while the transcript retains paperclip provenance. Attachment chips stay directly removable with focus moved to the attachment trigger when the focused chip is deleted.

The first and second rows remain compact rather than adding a decorative empty writing area. The byte meter appears only within 80 bytes of the actual 500-byte Blood limit; it shares the controller's UTF-8 byte-count utility, provides an accessible description and an error state, but leaves the controller's existing oversized-input send guard intact. Neither byte count nor a zero attachment count distracts from a short question.

## Motion and interaction

- The actual global pending flag retargets the send keycap from Send to Working, in a grid overlay that holds the same geometry; no simulated typing or progress.
- A user-selected Mode/Stance value or newly attached chip gets a short 150ms opacity/translation reveal; remounting an existing notebook or selecting another witness cannot replay it. Controls respond to press and suggested-question carets respond directionally.
- A newly accepted testimony record is placed on paper with a finite 250ms opacity/4px translation and a brief one-pixel neutral-ink line that draws across the genuine record boundary. The neutral color never implies the dialogue was verified. The confidentiality card only animates when the offer genuinely appears for the current witness, not when reopening an existing one.
- No new infinite animation, timer, animation library, layout-height transition or per-frame JS. Existing pending marks still run only while work is active. Reduced-motion mode removes every added transition/keyframe and the decorative record line. All text and actions remain immediately present and useful without motion.

## References applied

Reviewed the entire product-design-rules skill, its rules and reference notes; reviewed all 25 annotated avoids and 16 relevant product-reference images, including GPT/Codex prompt bars, clean agent chat, Bolter light/dark, Linear, Cursor components, Figma canvas controls, Vertus, Intuned, Exa, Ramp, Cloudflare, Dia and compact sidebar. One flat composer surface, only purposeful borders, plus for attachments and a weighted keycap are adapted from these, not a visual copy. Emil design engineering's purposeful/event-based motion, opacity/transform, fast retargetability and reduced-motion guidance complements AI4UI/Emil improve-animations and choreograph; Transitions patterns provide short state transitions and gesture feedback; Impeccable supports restrained hierarchy and mobile accessibility; Beautiful UI's composer/segmented/record patterns inform grouping but do not replace the app's accessible existing Radix/shadcn primitives. No new dependency or unnecessary UI kit.

## Verification

Six standalone React server-rendered Vitest tests cover baseline accessible labels, positive attachment counts and non-replayed historical chips, UTF-8 byte thresholds including multibyte characters, non-ask action isolation, genuine pending disabled state, and persisted testimony/offer without historical-entry animations. All six passed locally. The parent integration owns browser screenshot, keyboard, reduced-motion, 320/390/1440 viewport and interaction QA. These unit tests do not establish visual or runtime performance.

Changed files: InterviewComposer.tsx, InterviewView.tsx, polish-interview.css, interview-ui.test.ts. No game engine, model schema, async operation, transcript content, renderer, persistence or route behavior altered. Existing deterministic DitherAvatar is unchanged.
