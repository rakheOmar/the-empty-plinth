import type { BoardPlacements, Card, CaseFile, Notebook, SlotId } from '@/types/game';
import rawCase from '@/data/empty-plinth.json';
import { ALL_SLOT_IDS } from '@/lib/constants';

const caseFile = rawCase as unknown as CaseFile;

export function challengeEvidence(notebook: Notebook, slot: SlotId, pinned: readonly string[]) {
  const position = notebook.board[slot];
  const knownPosition = Boolean(position && position !== 'unknown');
  const collected = new Set(notebook.cards.map(card => card.id));
  const attached = new Set(pinned);
  const references = caseFile.cards.filter(card => collected.has(card.id) && card.facts?.[slot] !== undefined);
  const proofCandidates = references.map(card => ({
    value: card.facts![slot],
    ids: [card.id, ...(card.factNeeds?.[slot] ?? [])],
  }));
  const relevant = new Set(proofCandidates.flatMap(candidate => candidate.ids));
  const complete = proofCandidates.filter(candidate => candidate.ids.every(id => collected.has(id)));
  const conflicts = complete.filter(candidate => knownPosition && candidate.value !== position);
  const ready = conflicts.some(candidate => candidate.ids.every(id => attached.has(id)));
  const cards: Card[] = notebook.cards.filter(card => relevant.has(card.id));
  return { knownPosition, cards, ready, hasProof: complete.length > 0, hasConflict: conflicts.length > 0 };
}

export function draftBoardProblem(notebook: Notebook, draft: BoardPlacements, pinned: readonly string[]): string | null {
  const arthur = draft['1844-arthur'] ?? 'unknown';
  if (draft['1844-operator'] === 'Arthur' && arthur !== 'panel' && arthur !== 'unknown') {
    return 'Arthur cannot hold the panel and be elsewhere at 18:44:30. Revise his location or the operator.';
  }

  const visible = new Set(pinned);
  // Blood restricts new placements using exhibits shown in this pass, not all collected records.
  for (const turn of notebook.transcript.arthur) {
    if (turn.pass === notebook.pass) turn.shown.forEach(id => visible.add(id));
  }
  for (const card of caseFile.cards) {
    if (!visible.has(card.id)) continue;
    for (const [key, observed] of Object.entries(card.facts ?? {})) {
      const value = draft[key as SlotId];
      if (value && value !== 'unknown' && value !== observed &&
          (card.factNeeds?.[key] ?? []).every(id => visible.has(id))) {
        const [row, subject] = key.split('-');
        const time = `${row.slice(0, 2)}:${row.slice(2)}`;
        return `An attached record conflicts with your ${time} ${subject} placement. Check ${card.title}, or leave the placement unset.`;
      }
    }
  }
  return null;
}

export interface ChallengeAttempt {
  slot: SlotId;
  pass: number;
  turnCount: number;
  before: BoardPlacements;
}

export interface ChallengeOutcome {
  kind: 'revised' | 'withdrawn' | 'unchanged' | 'not-recorded';
  slot: SlotId;
  pass: number;
  turnCount: number;
  before: string;
  after: string;
  otherChanges: SlotId[];
}

export function startChallenge(notebook: Notebook, slot: SlotId): ChallengeAttempt {
  return {
    slot, pass: notebook.pass, turnCount: notebook.transcript.arthur.length,
    before: { ...notebook.board },
  };
}

export function finishChallenge(attempt: ChallengeAttempt, notebook: Notebook): ChallengeOutcome | null {
  const turnCount = notebook.transcript.arthur.length;
  if (notebook.pass !== attempt.pass || turnCount < attempt.turnCount) return null;
  const recorded = notebook.transcript.arthur.slice(attempt.turnCount).some(turn => turn.pass === attempt.pass);
  const before = attempt.before[attempt.slot] ?? 'unknown';
  const after = notebook.board[attempt.slot] ?? 'unknown';
  const otherChanges = recorded
    ? ALL_SLOT_IDS.filter(slot =>
        slot !== attempt.slot && (attempt.before[slot] ?? 'unknown') !== (notebook.board[slot] ?? 'unknown'))
    : [];
  return {
    kind: !recorded ? 'not-recorded' : before === after ? 'unchanged' : after === 'unknown' ? 'withdrawn' : 'revised',
    slot: attempt.slot, pass: attempt.pass, turnCount, before, after, otherChanges,
  };
}

export function nextSupportedChallenge(notebook: Notebook, current: SlotId, pinned: readonly string[]): SlotId | undefined {
  return ALL_SLOT_IDS.find(slot =>
    slot !== current && challengeEvidence(notebook, slot, pinned).ready);
}
