import type {
  CastMember,
  NavRoute,
  SlotCol,
  SlotId,
  SlotRow,
  WitnessId,
} from '@/types/game';

export const MAX_QUESTION_BYTES = 500;

export function questionByteLength(question: string): number {
  return new TextEncoder().encode(question).length;
}

export const NAV_ITEMS = [
  { id: 'establishing', label: 'Desk', title: 'Alderbrook Civic Hall', key: '0' },
  { id: 'leads', label: 'Leads', title: 'Open leads', key: '1' },
  { id: 'evidence', label: 'Evidence', title: 'Evidence', key: '2' },
  { id: 'board', label: 'Board', title: 'Reconstruction', key: '3' },
  { id: 'witness', label: 'Interview', title: 'Interview', key: '4' },
  { id: 'compare', label: 'Passes', title: 'Witness pass comparison', key: '5' },
  { id: 'timeline', label: 'Timeline', title: 'Timeline', key: '6' },
  { id: 'report', label: 'Report', title: 'Public report', key: '7' },
  { id: 'cast', label: 'Cast', title: 'Case cast', key: '8' },
] as const satisfies readonly { id: NavRoute; label: string; title: string; key: string }[];

export const NAV_ROUTES: readonly NavRoute[] = NAV_ITEMS.map(({ id }) => id);

export function routeForShortcut(key: string): NavRoute | undefined {
  return NAV_ITEMS.find((item) => item.key === key)?.id;
}

export const VIEW_TITLES = Object.fromEntries(
  NAV_ITEMS.map(({ id, title }) => [id, title]),
) as Record<NavRoute, string>;

export const CAST_ROSTER: readonly CastMember[] = [
  { id: 'arthur', name: 'Arthur Bell', role: 'Evening guard', group: 'Witness' },
  { id: 'june', name: 'June Bell', role: 'Setup apprentice', group: 'Witness' },
  { id: 'sato', name: 'Mina Sato', role: 'Hall curator', group: 'Witness' },
  { id: 'mara', name: 'Mara Vale', role: 'Investigator', group: 'Cast' },
  { id: 'tom', name: 'Tom', role: 'Delivery driver', group: 'Cast' },
  { id: 'clerk', name: 'Hall Clerk', role: 'Running order', group: 'Cast' },
  { id: 'reporter', name: 'Reporter', role: 'Morning press', group: 'Cast' },
  { id: 'edna', name: 'Edna Reyes', role: 'Archive reel', group: 'Cast' },
  { id: 'daria', name: 'Daria Kowalski', role: 'Facilities lead', group: 'Cast' },
  { id: 'runner', name: 'Setup Runner', role: 'Apron delivery', group: 'Cast' },
];

export const CARD_CHARACTER: Record<string, CastMember['id']> = {
  duty: 'arthur',
  'apprentice-key': 'june',
  correction: 'june',
  urn: 'tom',
  program: 'clerk',
  handoff: 'clerk',
  bulletin: 'reporter',
  'reyes-draft': 'edna',
  transfer: 'daria',
  runner: 'runner',
};

export const FIRST_LEAD_ID = 'security';
export const FIRST_LEAD_SEARCH_ID = 'search-first-lead';

export const FINDING_LABELS: Record<string, string> = {
  recovery: 'Locate the capsule',
  door: 'Side-door incident',
  'public-june': 'Identify panel operator',
  custody: 'Custody record',
  motive: 'Delay motive',
};

export const STARTER_QUESTIONS: Record<WitnessId, readonly string[]> = {
  arthur: [
    'Tell me about your shift.',
    'What happened at the front desk last evening?',
    'Did you leave the desk at any point?',
  ],
  june: [
    'What was your role in setting up the ceremony?',
    'Who did you work with yesterday?',
    'What did you see at the hall last evening?',
  ],
  sato: [
    'What do you know about the missing capsule?',
    'What was planned for the ceremony?',
    'When did you notice the empty shelf?',
  ],
};

function chronology(day: 0 | 1, hour: number, minute: number, second = 0): number {
  return ((day * 24 + hour) * 60 + minute) * 60 + second;
}

export const TIMELINE_HINTS: Record<string, { time: string; chronology: number; caveat: string }> = {
  transfer: { time: '17:40', chronology: chronology(0, 17, 40), caveat: 'Omits the destination crate ID.' },
  door: { time: '18:42–18:46', chronology: chronology(0, 18, 42), caveat: 'Log records Badge #04, not who carried it.' },
  'apprentice-key': { time: '18:34–19:01', chronology: chronology(0, 18, 34), caveat: 'Shows who checked out the locker key, not who worked the panel.' },
  alley: { time: '18:42–18:46', chronology: chronology(0, 18, 42), caveat: 'Exterior feed only; interior panel needs synced footage.' },
  panel: { time: '18:44:02–18:45:01', chronology: chronology(0, 18, 44, 2), caveat: 'Shows an apprentice cuff, not a face.' },
  runner: { time: '18:44', chronology: chronology(0, 18, 44), caveat: 'Independent account, though the runner didn’t see Arthur outside.' },
  overnight: { time: '20:00–07:30', chronology: chronology(0, 20, 0), caveat: 'Morning roster tracks arrivals, not interior transfers.' },
  handoff: { time: '07:42', chronology: chronology(1, 7, 42), caveat: 'Clerk’s copy covering this one item.' },
  'reyes-draft': { time: '07:48', chronology: chronology(1, 7, 48), caveat: 'An objection on its own doesn’t prove a funding threat.' },
  bulletin: { time: '07:55 → 08:16', chronology: chronology(1, 7, 55), caveat: 'Drafted at 07:55, sent to press at 08:16.' },
};

export const SLOT_TIMES: Record<SlotRow, { short: string; precise: string }> = {
  '1842': { short: '18:42', precise: '18:42:00' },
  '1844': { short: '18:44', precise: '18:44:30' },
  '1846': { short: '18:46', precise: '18:46:00' },
};

export const SLOT_SUBJECTS: Record<SlotCol, { label: string; spoken: string }> = {
  arthur: { label: 'Arthur', spoken: 'Arthur' },
  carton: { label: 'Carton', spoken: 'carton' },
  operator: { label: 'Operator', spoken: 'panel operator' },
};

export const SLOT_ROWS: readonly SlotRow[] = Object.keys(SLOT_TIMES) as SlotRow[];
export const SLOT_COLS: readonly SlotCol[] = Object.keys(SLOT_SUBJECTS) as SlotCol[];
export const ALL_SLOT_IDS: readonly SlotId[] = SLOT_ROWS.flatMap((r) =>
  SLOT_COLS.map((c) => `${r}-${c}` as SlotId),
);

export function slotDescription(slot: SlotId) {
  const [row, col] = slot.split('-') as [SlotRow, SlotCol];
  return { time: SLOT_TIMES[row], subject: SLOT_SUBJECTS[col] };
}

export function formatSlotLabel(slot: SlotId, subjectStyle: 'label' | 'spoken' = 'label'): string {
  const { time, subject } = slotDescription(slot);
  return `${time.precise} · ${subject[subjectStyle]}`;
}

export function formatSlotValue(value: string, unknownLabel = 'Unknown'): string {
  if (!value || value === 'unknown') return unknownLabel;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export const WITNESS_NAME = Object.fromEntries(
  CAST_ROSTER.filter((member) => member.group === 'Witness').map(({ id, name }) => [id, name]),
) as Record<WitnessId, string>;

export function isSlotId(value: string): value is SlotId {
  return (ALL_SLOT_IDS as readonly string[]).includes(value);
}

export function isNavRoute(value: string): value is NavRoute {
  return (NAV_ROUTES as readonly string[]).includes(value);
}

export function asArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}
