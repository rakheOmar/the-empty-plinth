import { describe, expect, it } from 'vitest';
import { isShareableExhibit, shareableExhibitIds } from '@/lib/evidence-access';
import { sampleNotebook } from './notebook-fixture';

describe('shareable exhibit access', () => {
  it('requires actual collection, preserves public records, and excludes the protected correction', () => {
    const notebook = sampleNotebook();
    notebook.protected = true;
    notebook.cards.push({ id: 'correction', title: 'Confidential correction', text: 'Private record', facts: [] });
    expect(isShareableExhibit(notebook, 'accession')).toBe(true);
    expect(isShareableExhibit(notebook, 'correction')).toBe(false);
    expect(isShareableExhibit(notebook, 'missing')).toBe(false);
    expect(isShareableExhibit(null, 'accession')).toBe(false);
    expect(shareableExhibitIds(notebook, ['correction', 'missing', 'accession', 'accession'])).toEqual(['accession']);
    expect(notebook.cards.map(card => card.id)).toContain('correction');
  });
});

import { canExecuteInterview, canSendInterview, createInitialState, gameReducer } from '@/state/game-machine';
import type { InterviewCommand } from '@/types/game';

const ask = (show: string[]): InterviewCommand => ({
  mode: 'ask', id: 'arthur', stance: 'press', show, question: 'What happened?', slot: '',
});

describe('private evidence admission', () => {
  function protectedNotebook() {
    const notebook = sampleNotebook();
    notebook.protected = true;
    notebook.cards.push({ id: 'correction', title: 'Confidential correction', text: 'Private record', facts: [] });
    notebook.report = { private_note: 'Confidential correction' };
    return notebook;
  }

  it('rejects direct pin, explicit interview, and retryable private or unknown record requests', () => {
    const notebook = protectedNotebook();
    let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
    expect(gameReducer(state, { type: 'TOGGLE_PIN', cardId: 'correction' })).toBe(state);
    expect(gameReducer(state, { type: 'TOGGLE_PIN', cardId: 'missing' })).toBe(state);
    expect(gameReducer(state, { type: 'PIN_CARDS', cardIds: ['missing', 'correction'] })).toBe(state);
    state = gameReducer(state, { type: 'PIN_CARDS', cardIds: ['accession', 'correction', 'missing'] });
    expect(state.pinned).toEqual(['accession']);
    expect(canExecuteInterview(state, ask(['accession']))).toBe(true);
    for (const id of ['correction', 'missing']) {
      const command = ask([id]);
      expect(canExecuteInterview(state, command)).toBe(false);
      expect(gameReducer(state, { type: 'START_OPERATION', id: 1, request: { kind: 'interview', command } })).toBe(state);
      const stale = { ...state, lastInterview: { status: 'failed' as const, retried: false, command } };
      expect(gameReducer(stale, { type: 'START_OPERATION', id: 2, request: { kind: 'retry' } })).toBe(stale);
    }
    expect(state.notebook?.report?.private_note).toBe('Confidential correction');
  });

  it('drops stale pins when private status becomes binding or the notebook refreshes', () => {
    const notebook = protectedNotebook();
    const initial = { ...createInitialState(), pinned: ['accession', 'correction', 'missing'] };
    const ready = gameReducer(initial, { type: 'ENGINE_READY', notebook });
    expect(ready.pinned).toEqual(['accession']);
    const stale = { ...ready, pinned: ['correction', 'accession'], question: 'What happened?' };
    expect(canSendInterview(stale)).toBe(false);
    const running = gameReducer(stale, { type: 'START_OPERATION', id: 1, request: { kind: 'search', leadId: 'security' } });
    const refreshed = gameReducer(running, { type: 'OP_SUCCEEDED', id: 1, notebook });
    expect(refreshed.pinned).toEqual(['accession']);
    expect(canSendInterview(refreshed)).toBe(true);
    expect(refreshed.notebook?.cards.some(card => card.id === 'correction')).toBe(true);
  });
});
