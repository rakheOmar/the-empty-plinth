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
  panel: { group: 'door' },
  'coat-rack': {
    group: 'door',
    title: 'Trace the marked carton seen outside.',
    gate: defineGate({
      prompt: 'Compare the accession card and exterior footage. What is the sound way to pursue the carton?',
      sourceIds: ['accession', 'alley'],
      reviewHint: 'The accession describes the capsule. The footage records the carton’s markings and movement; checking the contents requires a separate inspection.',
      options: [
        { id: 'red-tag', label: 'Treat the carton as TC-1976 because Arthur carried it inside after the override.' },
        { id: 'yellow-tape', label: 'Trace the double yellow tape and FRAGILE-TOP sticker. The footage records movement, not whether the carton contains TC-1976.' },
        { id: 'tc-1976', label: 'Rule out TC-1976 because the footage shows packaging, not brass and oak.' },
      ],
      answers: { 'yellow-tape': ['accession', 'alley'] },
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
      prompt: 'What do both camera feeds, the door log and the key register establish together, before checking with the setup runner?',
      sourceIds: ['apprentice-key', 'door', 'panel', 'alley'],
      reviewHint: 'Compare where the men were while the interior button was held. Then separate what the key window and standard cuff establish from what would identify the hand.',
      options: [
        { id: '1834', label: 'Both men were outside during the override. June’s key window covers the override and the cuff fits apprentice trim, but the operator is not yet identified.' },
        { id: '1800', label: 'Arthur could have held the interior button: the badge log does not identify who was outside.' },
        { id: '0740', label: 'June’s key window covers the override and the cuff is apprentice trim, so together those records identify her at the panel.' },
      ],
      answers: { '1834': ['apprentice-key', 'panel', 'alley'] },
      bypassTip: { id: 'runner-tip', label: 'Tip from June' },
    }),
  },
  annex: { group: 'capsule' },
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
      prompt: 'Which record you’ve collected gives you a reason to check who had custody of the capsule?',
      sourceIds: ['transfer', 'bulletin'],
      reviewHint: 'Look for a record of the capsule’s movement or a disputed account of when it disappeared. An inventory entry tells you what it is, not who had it.',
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
      prompt: 'What should you check in the archive after comparing the approved running order with the bulletin?',
      sourceIds: ['program', 'bulletin'],
      reviewHint: 'One record tells you what was approved and who can change it; the other reports what allegedly happened to the capsule. Does either establish that the recording should be removed?',
      options: [
        { id: 'reyes', label: 'Check R-1976-04. The bulletin reports a loss but records no authorized change to the program.' },
        { id: 'receipt', label: 'Skip R-1976-04. Treat the bulletin as authorization to remove the recording from the program.' },
        { id: 'tie', label: 'Skip R-1976-04. Treat the reported loss as proof the recording cannot be recovered.' },
      ],
      answers: { 'reyes': ['program', 'bulletin'] },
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
