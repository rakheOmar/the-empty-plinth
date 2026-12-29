import { describe, expect, it, vi } from 'vitest';
import type { BloodEngine } from '@/lib/blood-engine';
import { cueForAcceptedEvent } from '@/lib/game-audio-feedback';
import { createGameOperations } from '@/state/game-operations';
import { canRetryInterview, canSendInterview, createInitialState, gameReducer, type GameEvent } from '@/state/game-machine';
import type { EngineState, InterviewCommand } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const question = 'How do the west door entries fit your signed duty sheet?';
const prepare: GameEvent = {
  type: 'PREPARE_INTERVIEW_DRAFT', witnessId: 'arthur', question, cardIds: ['door', 'duty'],
};

function init() {
  const notebook = sampleNotebook();
  notebook.cards.push(
    { id: 'door', title: 'West door log', text: 'Collected', facts: [] },
    { id: 'duty', title: 'Duty sheet', text: 'Collected', facts: [] },
  );
  let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
  state = gameReducer(state, { type: 'NAVIGATE', route: 'witness' });
  return state;
}

describe('suggested questions prepare an explicit draft, never an interview operation', () => {
  it('replaces only draft fields and the exact suggested evidence set, then sends only when explicitly requested', async () => {
    let state = init();
    const dispatch = (event: GameEvent) => {
      const next = gameReducer(state, event);
      if (next === state) return false;
      state = next;
      return true;
    };
    let engineState: EngineState = {};
    const engine = {
      getState: vi.fn(() => engineState),
      getNotebook: vi.fn(() => state.notebook),
    } as unknown as BloodEngine;
    const interview = vi.fn(async (_engine: BloodEngine, _command: InterviewCommand) => { engineState = { ...engineState }; });
    const play = vi.fn();
    const operations = createGameOperations({ readState: () => state, dispatch, getEngine: () => engine, interview, play });
    dispatch({ type: 'PIN_CARDS', cardIds: ['accession'] });
    dispatch({ type: 'SET_QUESTION', question: 'Previous unrelated draft' });
    dispatch({ type: 'SET_MODE', mode: 'reconstruct' });
    const oldCommand: InterviewCommand = {
      mode: 'ask', id: 'arthur', question: 'Stale failed question', stance: 'press', show: ['accession'], slot: '',
    };
    state = { ...state, lastInterview: { command: oldCommand, status: 'failed', retried: false } };
    const before = state;
    expect(canRetryInterview(before)).toBe(true);

    expect(dispatch(prepare)).toBe(true);
    expect(state.mode).toBe('ask');
    expect(state.question).toBe(question);
    expect(state.pinned).toEqual(['door', 'duty']);
    expect(state.questionRevision).toBe(before.questionRevision + 1);
    expect(state.notebook).toBe(before.notebook);
    expect(state.asyncStatus).toBe('idle');
    expect(state.activeOperationId).toBeNull();
    expect(state.lastInterview).toBeNull();
    expect(canRetryInterview(state)).toBe(false);
    expect(canSendInterview(state)).toBe(true);
    expect(interview).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    expect(cueForAcceptedEvent(prepare, before, state)).toBe('paper');

    const edited = 'How do these entries fit your signed duty sheet?';
    dispatch({ type: 'SET_QUESTION', question: edited });
    dispatch({ type: 'UNPIN', cardId: 'duty' });
    expect(interview).not.toHaveBeenCalled();
    const actual: InterviewCommand = {
      mode: state.mode, id: state.witness, stance: state.stance, show: state.pinned,
      question: state.question.trim(), slot: '',
    };
    expect(await operations.execute({ kind: 'interview', command: actual })).toBe(true);
    expect(interview).toHaveBeenCalledTimes(1);
    expect(interview.mock.calls[0][1]).toEqual({ ...actual, question: edited, show: ['door'] });
    expect(state.question).toBe('');
    expect(state.pinned).toEqual(['door']);
  });

  it('clears unrelated pins for a neutral draft and does not change records or launch a command', () => {
    let state = init();
    state = gameReducer(state, { type: 'PIN_CARDS', cardIds: ['accession', 'door'] });
    const next = gameReducer(state, { ...prepare, question: 'Tell me about your shift.', cardIds: [] });
    expect(next.pinned).toEqual([]);
    expect(next.question).toBe('Tell me about your shift.');
    expect(next.notebook).toBe(state.notebook);
    expect(next.asyncStatus).toBe('idle');
    expect(next.activeOperationId).toBeNull();
  });

  it('rejects stale witness, inaccessible source, active operation, closed case and unavailable Ask mode atomically', () => {
    const state = init();
    expect(gameReducer(state, { ...prepare, witnessId: 'june' })).toBe(state);
    expect(gameReducer(state, { ...prepare, witnessId: 'sato' })).toBe(state);
    expect(gameReducer(state, { ...prepare, cardIds: ['duty', 'missing'] })).toBe(state);
    expect(gameReducer(state, { ...prepare, question: ' ' })).toBe(state);
    expect(gameReducer(state, { ...prepare, question: '😀'.repeat(126) })).toBe(state);

    const withCorrection = {
      ...state,
      notebook: {
        ...state.notebook!, protected: true,
        cards: [...state.notebook!.cards, { id: 'correction', title: 'Private correction', text: 'Private', facts: [] }],
      },
    };
    expect(gameReducer(withCorrection, { ...prepare, cardIds: ['door', 'correction'] })).toBe(withCorrection);
    const closed = { ...state, notebook: { ...state.notebook!, filed: true } };
    expect(gameReducer(closed, prepare)).toBe(closed);
    const busy = { ...state, asyncStatus: 'interviewing' as const, activeOperationId: 1 };
    expect(gameReducer(busy, prepare)).toBe(busy);
    const offRoute = { ...state, route: 'report' as const };
    expect(gameReducer(offRoute, prepare)).toBe(offRoute);
    const unavailable = { ...state, notebook: { ...state.notebook!,
      witnesses: state.notebook!.witnesses.map(w => w.id === 'arthur' ? { ...w, modes: ['question' as const] } : w),
    } };
    expect(gameReducer(unavailable, prepare)).toBe(unavailable);
  });
});
