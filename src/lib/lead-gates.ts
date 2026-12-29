import type { Card, Notebook } from '@/types/game';

export type LeadGroupKey = 'door' | 'capsule' | 'custody';

export interface LeadGateOption {
  id: string;
  label: string;
}

export interface LeadGate {
  prompt: string;
  options: readonly LeadGateOption[];
  sourceIds: readonly string[];
  reviewHint: string;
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
    title: 'Verify the log, then inspect the recessed switch.',
    gate: defineGate({
      prompt: 'Which interval in the west door log records the override itself?',
      sourceIds: ['door'],
      reviewHint: 'Separate the badge scans, the door propped interval and the hold-to-mute entry.',
      options: [
        { id: 'full', label: '18:42:00–18:46:00' },
        { id: 'overnight', label: '20:00–07:30' },
        { id: 'short', label: '18:44:02–18:45:01' },
      ],
      answers: { 'short': ['door'] },
    }),
  },
  'coat-rack': {
    group: 'door',
    title: 'Trace the marked carton seen outside.',
    gate: defineGate({
      prompt: 'Which marking lets you match the carton from the exterior footage?',
      sourceIds: ['alley'],
      reviewHint: 'Look at the packaging seen beside the van, not the capsule or its storage crate.',
      options: [
        { id: 'red-tag', label: 'Red Annex tag' },
        { id: 'yellow-tape', label: 'Double yellow tape' },
        { id: 'tc-1976', label: 'Brass stencil TC-1976' },
      ],
      answers: { 'yellow-tape': ['alley'] },
      bypassTip: { id: 'ask-tom', label: 'Tip from Arthur' },
    }),
  },
  roster: {
    group: 'door',
    gate: defineGate({
      prompt: 'What can you establish from the panel footage without guessing who it is?',
      sourceIds: ['panel'],
      reviewHint: 'Check what the camera actually sees. Clothing is not a positive identification.',
      options: [
        { id: 'badge', label: 'The owner of Badge #04' },
        { id: 'receipt', label: 'A coffee urn receipt' },
        { id: 'cuff', label: 'An apprentice cuff, no face' },
      ],
      answers: { 'cuff': ['panel'] },
      bypassTip: { id: 'ask-june', label: 'Tip from Arthur' },
    }),
  },
  runner: {
    group: 'door',
    gate: defineGate({
      prompt: 'Which key checkout interval overlaps the synchronized override?',
      sourceIds: ['apprentice-key', 'door', 'panel', 'alley'],
      reviewHint: 'Match the checkout and return times to the override. A key record alone cannot identify the operator.',
      options: [
        { id: '1834', label: '18:34 to 19:01' },
        { id: '1800', label: '18:00 to 20:00' },
        { id: '0740', label: '07:40 to 07:42' },
      ],
      answers: { '1834': ['apprentice-key', 'panel', 'alley'] },
      bypassTip: { id: 'runner-tip', label: 'Tip from June' },
    }),
  },
  annex: {
    group: 'capsule',
    gate: defineGate({
      prompt: 'Where did the 17:40 work order say the capsule went?',
      sourceIds: ['transfer'],
      reviewHint: 'Follow the recorded destination. The work-order carbon does not identify the actual crate number.',
      options: [
        { id: 'basement', label: 'Basement crate #19' },
        { id: 'red-annex', label: 'A dry, red-tagged Annex crate' },
        { id: 'coat-rack', label: 'Behind the lobby coat rack' },
      ],
      answers: { 'red-annex': ['transfer'] },
    }),
  },
  'crate-11': {
    group: 'capsule',
    title: 'Inspect the matching Annex crate.',
    gate: defineGate({
      prompt: 'Which crate meets both the accession card and the maintenance carbon?',
      sourceIds: ['accession', 'transfer', 'crates'],
      reviewHint: 'Compare the capsule’s recorded net weight with both the tag and the candidate crates. One matching detail is not enough.',
      options: [
        { id: 'crate-14', label: 'Annex #14 (red tag, 4.1 kg)' },
        { id: 'crate-19', label: 'Basement #19 (no red tag, 8.4 kg)' },
        { id: 'crate-11', label: 'Annex A-1 #11 (red tag, 8.4 kg)' },
      ],
      answers: { 'crate-11': ['accession', 'transfer', 'crates'] },
      bypassCards: ['handoff'],
    }),
  },
  clerk: {
    group: 'custody',
    title: 'Request the clerk’s single-item custody copy.',
    gate: defineGate({
      prompt: 'Which record in your notebook entitles you to the custody copy?',
      sourceIds: ['transfer', 'bulletin'],
      reviewHint: 'The clerk needs a documented transfer or disputed custody claim, not just an inventory entry. You must have the exhibit.',
      options: [
        { id: 'accession', label: 'Accession card' },
        { id: 'bulletin', label: 'Reporter’s bulletin copy' },
        { id: 'transfer', label: 'Maintenance carbon #47' },
      ],
      answers: { transfer: ['transfer'], bulletin: ['bulletin'] },
      bypassTip: { id: 'ask-clerk', label: 'Tip from Sato' },
    }),
  },
  archive: {
    group: 'custody',
    gate: defineGate({
      prompt: 'Which reel on the running order follows the donor tribute?',
      sourceIds: ['program'],
      reviewHint: 'Check the approved sequence and the archive reel reference, not the delivery receipt or custody tie.',
      options: [
        { id: 'reyes', label: 'R-1976-04' },
        { id: 'receipt', label: 'M-418' },
        { id: 'tie', label: 'S-441' },
      ],
      answers: { 'reyes': ['program'] },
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

export function collectedGateSources(gate: LeadGate, notebook: Notebook): Card[] {
  return gate.sourceIds.flatMap((id) => notebook.cards.filter((card) => card.id === id));
}
