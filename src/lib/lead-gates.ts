import type { Notebook } from '@/types/game';

export type LeadGroupKey = 'door' | 'capsule' | 'custody';

export interface LeadGateOption {
  id: string;
  label: string;
}

export interface LeadGate {
  prompt: string;
  options: readonly LeadGateOption[];
  /** Returns true when the chosen option matches what the collected exhibits support. */
  validate: (optionId: string, notebook: Notebook) => boolean;
  /** Optional witness tip(s) that bypass this deduction check. */
  bypassTip?: { id: string; label: string };
  /** Optional collected exhibit(s) that make this lead directly searchable. */
  bypassCards?: readonly string[];
}

export const LEAD_GROUP_LABELS: Record<LeadGroupKey, string> = {
  door: 'Side door',
  capsule: 'Capsule & Annex',
  custody: 'Custody & press',
};

export const LEAD_GROUP_ORDER: readonly LeadGroupKey[] = ['door', 'capsule', 'custody'];

export const LEAD_GROUP_MAP: Record<string, LeadGroupKey> = {
  security: 'door',
  panel: 'door',
  alley: 'door',
  'coat-rack': 'door',
  roster: 'door',
  runner: 'door',
  'runner-tip': 'door',
  maintenance: 'capsule',
  annex: 'capsule',
  'crate-11': 'capsule',
  press: 'custody',
  clerk: 'custody',
  archive: 'custody',
  donor: 'custody',
};

/** Non-spoiler display overrides for leads whose engine label gives away the answer. */
export const LEAD_TITLE_OVERRIDES: Record<string, string> = {
  'crate-11': 'Inspect the matching Annex crate.',
  'coat-rack': 'Trace the marked carton seen outside.',
  clerk: 'Request the clerk’s single-item custody copy.',
};

export const LEAD_GATES: Record<string, LeadGate> = {
  panel: {
    prompt: 'According to the west door log, how long was the override held?',
    options: [
      { id: 'short', label: '18:44:02–18:45:01' },
      { id: 'full', label: '18:42:00–18:46:00' },
      { id: 'overnight', label: '20:00–07:30' },
    ],
    validate: (id) => id === 'short',
  },
  'coat-rack': {
    prompt: 'Which marking lets you match the carton from the exterior footage?',
    options: [
      { id: 'yellow-tape', label: 'Double yellow tape' },
      { id: 'red-tag', label: 'Red Annex tag' },
      { id: 'tc-1976', label: 'Brass stencil TC-1976' },
    ],
    validate: (id) => id === 'yellow-tape',
    bypassTip: { id: 'ask-tom', label: 'Tip from Arthur' },
  },
  roster: {
    prompt: 'What does the interior override footage actually narrow down?',
    options: [
      { id: 'cuff', label: 'An apprentice cuff, no face' },
      { id: 'badge', label: 'The owner of Badge #04' },
      { id: 'receipt', label: 'A coffee urn receipt' },
    ],
    validate: (id) => id === 'cuff',
    bypassTip: { id: 'ask-june', label: 'Tip from Arthur' },
  },
  runner: {
    prompt: 'When did the locker key register show the key was out?',
    options: [
      { id: '1834', label: '18:34 to 19:01' },
      { id: '1800', label: '18:00 to 20:00' },
      { id: '0740', label: '07:40 to 07:42' },
    ],
    validate: (id) => id === '1834',
    bypassTip: { id: 'runner-tip', label: 'Tip from June' },
  },
  annex: {
    prompt: 'Where did Daria’s 17:40 work order say the capsule went?',
    options: [
      { id: 'red-annex', label: 'A dry, red-tagged Annex crate' },
      { id: 'basement', label: 'Basement crate #19' },
      { id: 'coat-rack', label: 'Behind the lobby coat rack' },
    ],
    validate: (id) => id === 'red-annex',
  },
  'crate-11': {
    prompt: 'Which crate matches TC-1976’s 8.4 kg weight and red tag?',
    options: [
      { id: 'crate-11', label: 'Annex A-1 #11 (red tag, 8.4 kg)' },
      { id: 'crate-14', label: 'Annex #14 (red tag, 4.1 kg)' },
      { id: 'crate-19', label: 'Basement #19 (no red tag, 8.4 kg)' },
    ],
    validate: (id) => id === 'crate-11',
    bypassCards: ['handoff'],
  },
  clerk: {
    prompt: 'Which record in your notebook entitles you to the custody copy?',
    options: [
      { id: 'transfer', label: 'Maintenance carbon #47' },
      { id: 'bulletin', label: 'Reporter’s bulletin copy' },
      { id: 'accession', label: 'Accession card' },
    ],
    validate: (id, notebook) => {
      const hasCard = (cardId: string) => notebook.cards.some((c) => c.id === cardId);
      return (id === 'transfer' && hasCard('transfer')) || (id === 'bulletin' && hasCard('bulletin'));
    },
    bypassTip: { id: 'ask-clerk', label: 'Tip from Sato' },
  },
  archive: {
    prompt: 'Which reel on the running order follows the donor tribute?',
    options: [
      { id: 'reyes', label: 'R-1976-04' },
      { id: 'receipt', label: 'M-418' },
      { id: 'tie', label: 'S-441' },
    ],
    validate: (id) => id === 'reyes',
  },
};

export function resolveLeadStatus(
  leadId: string,
  notebook: Notebook,
): { gate: LeadGate | null; bypassLabel: string | null } {
  const gate = LEAD_GATES[leadId];
  if (!gate) {
    if (leadId === 'runner-tip') return { gate: null, bypassLabel: 'Tip from June' };
    return { gate: null, bypassLabel: null };
  }
  if (gate.bypassTip && notebook.tips.includes(gate.bypassTip.id)) {
    return { gate: null, bypassLabel: gate.bypassTip.label };
  }
  if (gate.bypassCards?.some((cardId) => notebook.cards.some((c) => c.id === cardId))) {
    return { gate: null, bypassLabel: null };
  }
  return { gate, bypassLabel: null };
}

export function getLeadDisplayTitle(lead: { id: string; title: string }): string {
  return LEAD_TITLE_OVERRIDES[lead.id] ?? lead.title;
}
