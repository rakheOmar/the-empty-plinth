import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBloodEngine } from '@/lib/blood-engine';
import { cueForAcceptedEvent } from '@/lib/game-audio-feedback';
import { canRetryInterview, canSendInterview, createInitialState, gameReducer, type GameEvent } from '@/state/game-machine';
import { createGameOperations } from '@/state/game-operations';
import type { InterviewCommand, Notebook } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

async function realCase() {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return createBloodEngine();
}

function evidenceState(notebook: Notebook) {
  let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
  state = gameReducer(state, { type: 'NAVIGATE', route: 'evidence' });
  state = gameReducer(state, { type: 'SELECT_WITNESS', witnessId: 'sato' });
  state = gameReducer(state, { type: 'SELECT_CARD', cardId: 'handoff' });
  return state;
}

const prepare: GameEvent = { type: 'PREPARE_SINGLE_EXHIBIT', cardId: 'handoff', witnessId: 'sato' };

describe('single exhibit starts a new deliberately editable question', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('replaces unrelated pins, old question, Reply mode and stale retry with only the selected exhibit; explicit Send alone calls the interview', async () => {
    const engine = await realCase();
    engine.search('press');
    engine.search('clerk');
    const notebook = engine.getNotebook('sato', null);
    let state = evidenceState(notebook);
    const dispatch = (event: GameEvent) => {
      const next = gameReducer(state, event);
      if (next === state) return false;
      state = next;
      return true;
    };
    dispatch({ type: 'PIN_CARDS', cardIds: ['accession', 'bulletin'] });
    dispatch({ type: 'SET_MODE', mode: 'reply' });
    dispatch({ type: 'SET_QUESTION', question: 'Unrelated old question' });
    dispatch({ type: 'SET_PIN_OPEN', open: true });
    const stale: InterviewCommand = { mode: 'ask', id: 'sato', stance: 'reassure', show: ['accession'], question: 'Retry an old question?', slot: '' };
    state = { ...state, lastInterview: { command: stale, status: 'failed', retried: false } };
    const before = state;
    const raw = engine.getState();
    expect(canRetryInterview(before)).toBe(true);
    const interview = vi.fn(async (_engine: Awaited<ReturnType<typeof createBloodEngine>>, _command: InterviewCommand) => {});
    const play = vi.fn();
    const operations = createGameOperations({ readState: () => state, dispatch, getEngine: () => engine, interview, play });

    expect(dispatch(prepare)).toBe(true);
    expect(state.route).toBe('witness');
    expect(state.witness).toBe('sato');
    expect(state.mode).toBe('ask');
    expect(state.pinned).toEqual(['handoff']);
    expect(state.question).toBe('What can you tell me about this exhibit?');
    expect(state.questionRevision).toBe(before.questionRevision + 1);
    expect(state.scrollResetToken).toBe(before.scrollResetToken + 1);
    expect(state.pinOpen).toBe(false);
    expect(state.lastInterview).toBeNull();
    expect(state.notebook).toBe(before.notebook);
    expect(state.asyncStatus).toBe('idle');
    expect(state.activeOperationId).toBeNull();
    expect(engine.getState()).toEqual(raw);
    expect(canRetryInterview(state)).toBe(false);
    expect(canSendInterview(state)).toBe(true);
    expect(interview).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    expect(cueForAcceptedEvent(prepare, before, state)).toBe('paper');

    const edited = 'When was this custody acknowledgment signed?';
    dispatch({ type: 'SET_QUESTION', question: edited });
    const command: InterviewCommand = { mode: state.mode, id: state.witness, stance: state.stance,
      show: state.pinned, question: state.question, slot: '' };
    const context = engine.buildContext({ ...command, cards: command.show });
    expect(context.evidence.map(card => card.id)).toEqual(['handoff']);
    expect(context.question).toBe(edited);
    expect(interview).not.toHaveBeenCalled();
    expect(await operations.execute({ kind: 'interview', command })).toBe(true);
    expect(interview).toHaveBeenCalledTimes(1);
    expect(interview.mock.calls[0][1]).toEqual(command);
  });

  it('keeps the distinct attach action additive before or after a new draft', () => {
    const notebook = sampleNotebook();
    notebook.cards.push(
      { id: 'handoff', title: 'Custody slip', text: 'Collected', facts: [] },
      { id: 'bulletin', title: 'Bulletin', text: 'Collected', facts: [] },
    );
    let state = evidenceState(notebook);
    state = gameReducer(state, { type: 'PIN_CARDS', cardIds: ['accession'] });
    state = gameReducer(state, { type: 'TOGGLE_PIN', cardId: 'bulletin' });
    expect(state.pinned).toEqual(['accession', 'bulletin']);
    expect(state.route).toBe('evidence');
    const drafted = gameReducer(state, prepare);
    expect(drafted.pinned).toEqual(['handoff']);
    const composed = gameReducer(drafted, { type: 'TOGGLE_PIN', cardId: 'bulletin' });
    expect(composed.pinned).toEqual(['handoff', 'bulletin']);
    expect(composed.question).toBe(drafted.question);
  });

  it('rejects stale selected card/witness/route, unavailable mode, private or missing evidence, busy and filed states', () => {
    const notebook = sampleNotebook();
    notebook.cards.push({ id: 'handoff', title: 'Custody slip', text: 'Collected', facts: [] },
      { id: 'correction', title: 'Private correction', text: 'Record', facts: [] });
    const state = evidenceState(notebook);
    expect(gameReducer(state, { ...prepare, witnessId: 'arthur' })).toBe(state);
    expect(gameReducer(state, { ...prepare, cardId: 'accession' })).toBe(state);
    const missing = { ...state, selectedCard: 'missing' };
    expect(gameReducer(missing, { ...prepare, cardId: 'missing' })).toBe(missing);
    const privateState = { ...state, selectedCard: 'correction', notebook: { ...notebook, protected: true } };
    expect(gameReducer(privateState, { ...prepare, cardId: 'correction' })).toBe(privateState);
    const wrongMode: Notebook = { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, modes: ['question'] } : w) };
    const lockedWitness: Notebook = { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, available: false } : w) };
    for (const invalid of [
      { ...state, notebook: wrongMode },
      { ...state, notebook: lockedWitness },
      { ...state, route: 'witness' as const },
      { ...state, notebook: { ...notebook, filed: true } },
      { ...state, asyncStatus: 'interviewing' as const, activeOperationId: 1 },
      { ...state, notebookRefreshRequired: true },
    ]) {
      expect(gameReducer(invalid, prepare)).toBe(invalid);
    }
  });
});
