import type {
  CastMember,
  NavRoute,
  SlotCol,
  SlotId,
  SlotRow,
  WitnessId,
} from '@/types/game';

export const NAV_ROUTES: readonly NavRoute[] = [
  'establishing',
  'leads',
  'evidence',
  'board',
  'witness',
  'compare',
  'timeline',
  'report',
  'cast',
];

export const NAV_LABELS: Record<NavRoute, string> = {
  establishing: 'Desk',
  leads: 'Leads',
  evidence: 'Evidence',
  board: 'Board',
  witness: 'Interview',
  compare: 'Compare',
  timeline: 'Timeline',
  report: 'Report',
  cast: 'Cast',
};

export const VIEW_TITLES: Record<NavRoute, string> = {
  establishing: 'Alderbrook Civic Hall',
  leads: 'Open leads',
  evidence: 'Evidence',
  board: 'Reconstruction',
  witness: 'Interview',
  compare: 'Pass comparison',
  timeline: 'Timeline',
  report: 'Public report',
  cast: 'Case cast',
};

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

export const FINDING_LABELS: Record<string, string> = {
  recovery: 'Locate the capsule',
  door: 'Side-door incident',
  'public-june': 'Identify panel operator',
  custody: 'Custody record',
  motive: 'Delay motive',
};

export const STARTER_QUESTIONS: Record<WitnessId, readonly string[]> = {
  arthur: [
    'Did you stay at the desk all evening?',
    'Who brought the carton to the west door?',
    'Why was the buzzer held during your exit?',
  ],
  june: [
    'Why did you sign out a locker key at 18:34?',
    'Who else was in the corridor that evening?',
    'Would you put your account on the private record?',
  ],
  sato: [
    'When did you learn the capsule had moved?',
    'Why did the bulletin go out at 08:16?',
    'Was Edna Reyes’s reel part of the delay?',
  ],
};

export const TIMELINE_HINTS: Record<string, { time: string; caveat: string }> = {
  transfer: { time: '17:40', caveat: 'Omits the destination crate ID.' },
  door: { time: '18:42–18:46', caveat: 'Badge #04 alone does not identify its bearer.' },
  'apprentice-key': { time: '18:34–19:01', caveat: 'Locker key record does not prove presence at the panel.' },
  alley: { time: '18:42–18:46', caveat: 'Exterior feed only; interior panel needs synced footage.' },
  panel: { time: '18:44:02–18:45:01', caveat: 'Shows an apprentice cuff, not a face.' },
  runner: { time: '18:44', caveat: 'Independent account; did not witness Arthur outside.' },
  overnight: { time: '20:00–07:30', caveat: 'Morning roster tracks arrivals, not interior transfers.' },
  handoff: { time: '07:42', caveat: 'Single-item custody acknowledgment retained by the clerk.' },
  'reyes-draft': { time: '07:48', caveat: 'Objection alone does not prove a funding threat.' },
  bulletin: { time: '07:55 → 08:16', caveat: 'Drafted at 07:55, sent to press at 08:16.' },
};

export const SLOT_ROWS: readonly SlotRow[] = ['1842', '1844', '1846'];
export const SLOT_ROW_LABELS: readonly string[] = ['18:42', '18:44', '18:46'];
export const SLOT_COLS: readonly SlotCol[] = ['arthur', 'carton', 'operator'];
export const ALL_SLOT_IDS: readonly SlotId[] = SLOT_ROWS.flatMap((r) =>
  SLOT_COLS.map((c) => `${r}-${c}` as SlotId),
);

export const WITNESS_NAME: Record<WitnessId, string> = {
  arthur: 'Arthur Bell',
  june: 'June Bell',
  sato: 'Mina Sato',
};

export function isSlotId(value: string): value is SlotId {
  return (ALL_SLOT_IDS as readonly string[]).includes(value);
}

export function isNavRoute(value: string): value is NavRoute {
  return (NAV_ROUTES as readonly string[]).includes(value);
}

export function asArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}
