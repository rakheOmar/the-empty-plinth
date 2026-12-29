import type { Notebook } from '@/types/game';

export function isShareableExhibit(notebook: Notebook | null | undefined, cardId: string): boolean {
  return Boolean(notebook?.cards.some(card => card.id === cardId)) &&
    !(notebook?.protected && cardId === 'correction');
}

export function shareableExhibitIds(notebook: Notebook | null | undefined, cardIds: readonly string[]): string[] {
  return [...new Set(cardIds.filter(id => isShareableExhibit(notebook, id)))];
}
