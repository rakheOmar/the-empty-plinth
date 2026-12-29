import type { Notebook } from '@/types/game';

export type LeadGroupKey = 'door' | 'capsule' | 'custody';

export interface LeadGateOption {
  id: string;
  label: string;
}

export interface LeadGate {
  prompt: string;
  options: readonly LeadGateOption[];
  validate: (optionId: string, notebook: Notebook) => boolean;
  bypassTip?: { id: string; label: string };
  bypassCards?: readonly string[];
}

export const LEAD_GROUP_LABELS: Record<LeadGroupKey, string> = {
  door: 'Side door',
  capsule: 'Capsule & Annex',
  custody: 'Custody & press',
};

export const LEAD_GROUP_ORDER: readonly LeadGroupKey[] = ['door', 'capsule', 'custody'];

interface LeadPresentation {
  group: LeadGroupKey;
  title?: string;
  gate?: LeadGate;
  bypassLabel?: string;
}

type GateDefinition = Omit<LeadGate, 'validate'> & {
  answers: Record<string, readonly string[]>;
};

function defineGate({ answers, ...view }: GateDefinition): LeadGate {
  return {
    ...view,
    validate: (optionId, notebook) =>
      Object.hasOwn(answers, optionId) &&
      answers[optionId].every((cardId) => notebook.cards.some((card) => card.id === cardId)),
  };
}

const LEAD_PRESENTATION: Record<string, LeadPresentation> = {
  security: { group: 'door' },
  alley: { group: 'door' },
  'runner-tip': { group: 'door', bypassLabel: 'Tip from June' },
  maintenance: { group: 'capsule' },
  press: { group: 'custody' },
  donor: { group: 'custody' },
  panel: {
    group: 'door',
    gate: defineGate({
      prompt: 'According to the west door log, how long was the override held?',
      options: [
        { id: 'short', label: '18:44:02–18:45:01' },
        { id: 'full', label: '18:42:00–18:46:00' },
        { id: 'overnight', label: '20:00–07:30' },
      ],
      answers: { 'short': [] },
    }),
  },
  'coat-rack': {
    group: 'door',
    title: 'Trace the marked carton seen outside.',
    gate: defineGate({
      prompt: 'Which marking lets you match the carton from the exterior footage?',
      options: [
        { id: 'yellow-tape', label: 'Double yellow tape' },
        { id: 'red-tag', label: 'Red Annex tag' },
        { id: 'tc-1976', label: 'Brass stencil TC-1976' },
      ],
      answers: { 'yellow-tape': [] },
      bypassTip: { id: 'ask-tom', label: 'Tip from Arthur' },
    }),
  },
  roster: {
    group: 'door',
    gate: defineGate({
      prompt: 'What does the interior override footage actually narrow down?',
      options: [
        { id: 'cuff', label: 'An apprentice cuff, no face' },
        { id: 'badge', label: 'The owner of Badge #04' },
        { id: 'receipt', label: 'A coffee urn receipt' },
      ],
      answers: { 'cuff': [] },
      bypassTip: { id: 'ask-june', label: 'Tip from Arthur' },
    }),
  },
  runner: {
    group: 'door',
    gate: defineGate({
      prompt: 'When did the locker key register show the key was out?',
      options: [
        { id: '1834', label: '18:34 to 19:01' },
        { id: '1800', label: '18:00 to 20:00' },
        { id: '0740', label: '07:40 to 07:42' },
      ],
      answers: { '1834': [] },
      bypassTip: { id: 'runner-tip', label: 'Tip from June' },
    }),
  },
  annex: {
    group: 'capsule',
    gate: defineGate({
      prompt: 'Where did Daria’s 17:40 work order say the capsule went?',
      options: [
        { id: 'red-annex', label: 'A dry, red-tagged Annex crate' },
        { id: 'basement', label: 'Basement crate #19' },
        { id: 'coat-rack', label: 'Behind the lobby coat rack' },
      ],
      answers: { 'red-annex': [] },
    }),
  },
  'crate-11': {
    group: 'capsule',
    title: 'Inspect the matching Annex crate.',
    gate: defineGate({
      prompt: 'Which crate matches TC-1976’s 8.4 kg weight and red tag?',
      options: [
        { id: 'crate-11', label: 'Annex A-1 #11 (red tag, 8.4 kg)' },
        { id: 'crate-14', label: 'Annex #14 (red tag, 4.1 kg)' },
        { id: 'crate-19', label: 'Basement #19 (no red tag, 8.4 kg)' },
      ],
      answers: { 'crate-11': [] },
      bypassCards: ['handoff'],
    }),
  },
  clerk: {
    group: 'custody',
    title: 'Request the clerk’s single-item custody copy.',
    gate: defineGate({
      prompt: 'Which record in your notebook entitles you to the custody copy?',
      options: [
        { id: 'transfer', label: 'Maintenance carbon #47' },
        { id: 'bulletin', label: 'Reporter’s bulletin copy' },
        { id: 'accession', label: 'Accession card' },
      ],
      answers: { transfer: ['transfer'], bulletin: ['bulletin'] },
      bypassTip: { id: 'ask-clerk', label: 'Tip from Sato' },
    }),
  },
  archive: {
    group: 'custody',
    gate: defineGate({
      prompt: 'Which reel on the running order follows the donor tribute?',
      options: [
        { id: 'reyes', label: 'R-1976-04' },
        { id: 'receipt', label: 'M-418' },
        { id: 'tie', label: 'S-441' },
      ],
      answers: { 'reyes': [] },
    }),
  },
};

export const LEAD_GROUP_MAP = Object.fromEntries(
  Object.entries(LEAD_PRESENTATION).map(([id, entry]) => [id, entry.group]),
) as Record<string, LeadGroupKey>;

export const LEAD_GATES = Object.fromEntries(
  Object.entries(LEAD_PRESENTATION).flatMap(([id, entry]) => entry.gate ? [[id, entry.gate]] : []),
) as Record<string, LeadGate>;

export function resolveLeadStatus(
  leadId: string,
  notebook: Notebook,
): { gate: LeadGate | null; bypassLabel: string | null } {
  const presentation = LEAD_PRESENTATION[leadId];
  const gate = presentation?.gate;
  if (!gate) return { gate: null, bypassLabel: presentation?.bypassLabel ?? null };
  if (gate.bypassTip && notebook.tips.includes(gate.bypassTip.id)) {
    return { gate: null, bypassLabel: gate.bypassTip.label };
  }
  if (gate.bypassCards?.some((cardId) => notebook.cards.some((c) => c.id === cardId))) {
    return { gate: null, bypassLabel: null };
  }
  return { gate, bypassLabel: null };
}

export function getLeadDisplayTitle(lead: { id: string; title: string }): string {
  return LEAD_PRESENTATION[lead.id]?.title ?? lead.title;
}
