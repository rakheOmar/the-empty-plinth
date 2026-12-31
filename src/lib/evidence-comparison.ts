import type { Card, Notebook, WitnessId } from '@/types/game';
import { isShareableExhibit } from '@/lib/evidence-access';
import { getCustodyReplyGuidance, getInterviewSuggestions } from '@/lib/investigation-guidance';

export interface ExhibitPairAction {
  kind: 'specific' | 'generic';
  witnessId: WitnessId;
  mode: 'ask' | 'question' | 'reply';
  question: string;
  cardIds: [string, string];
}

export function comparisonOptions(notebook: Notebook | null, firstId: string): Card[] {
  return (notebook?.cards ?? []).filter(card => card.id !== firstId);
}

export function comparisonPair(notebook: Notebook | null, firstId: string, secondId: string): [Card, Card] | null {
  if (firstId === secondId) return null;
  const first = notebook?.cards.find(card => card.id === firstId);
  const second = notebook?.cards.find(card => card.id === secondId);
  return first && second ? [first, second] : null;
}

function samePair(ids: readonly string[], pair: readonly string[]): boolean {
  return ids.length === 2 && ids[0] !== ids[1] && pair.length === 2 && pair[0] !== pair[1] && pair.every(id => ids.includes(id));
}

export function getExhibitPairAction(notebook: Notebook | null, firstId: string, secondId: string, currentWitness: WitnessId): ExhibitPairAction | null {
  if (!notebook || notebook.filed || !comparisonPair(notebook, firstId, secondId)) return null;
  const cardIds: [string, string] = [firstId, secondId];
  if (!cardIds.every(id => isShareableExhibit(notebook, id))) return null;

  const reply = getCustodyReplyGuidance(notebook, 'sato', cardIds);
  const sato = notebook.witnesses.find(witness => witness.id === 'sato');
  if (reply?.ready && samePair(reply.records.map(card => card.id), cardIds) && !sato?.signed) {
    return { kind: 'specific', witnessId: 'sato', mode: 'reply', question: '', cardIds };
  }

  if (samePair(cardIds, ['panel', 'alley'])) {
    const arthur = notebook.witnesses.find(witness => witness.id === 'arthur');
    if (arthur?.available) {
      const question = getInterviewSuggestions(notebook, 'arthur').find(suggestion => samePair(suggestion.cards, cardIds))?.question;
      if (arthur.modes.includes('ask')) return {
        kind: 'specific', witnessId: 'arthur', mode: 'ask', question: question ?? 'How do these two records fit your account?', cardIds,
      };
      if (arthur.modes.includes('question')) return { kind: 'specific', witnessId: 'arthur', mode: 'question', question: '', cardIds };
    }
  }

  const selected = notebook.witnesses.find(witness => witness.id === currentWitness);
  if (!selected?.available || !selected.modes.includes('ask')) return null;
  return { kind: 'generic', witnessId: currentWitness, mode: 'ask', question: 'What can you tell me about these two exhibits?', cardIds };
}
