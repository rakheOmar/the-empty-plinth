import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EvidenceView, ExhibitPairView } from '@/components/EvidenceView';
import { createBloodEngine } from '@/lib/blood-engine';
import { comparisonOptions, comparisonPair, getExhibitPairAction } from '@/lib/evidence-comparison';
import { canSendInterview, createInitialState, gameReducer, type GameEvent } from '@/state/game-machine';
import { createGameOperations } from '@/state/game-operations';
import type { InterviewCommand, Notebook, WitnessId } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const noop = () => {};
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function realCase() {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return createBloodEngine();
}

function renderPair(notebook: Notebook, firstId: string, secondId: string, closed = false, busy = false, witness: WitnessId = 'arthur') {
  return renderToStaticMarkup(createElement(ExhibitPairView, {
    notebook, firstId, secondId, closed, busy, witness, onPreparePair: noop,
  }));
}

function renderEvidence(notebook: Notebook, selectedCard: string, closed = false) {
  return renderToStaticMarkup(createElement(EvidenceView, {
    notebook, selectedCard, closed, busy: false, pinned: [], onTogglePin: noop,
    witness: 'arthur', onPrepareQuestion: noop, onPreparePair: noop, onSelectCard: noop, onViewCast: noop,
  }));
}

function evidenceState(notebook: Notebook, selectedCard: string) {
  let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
  state = gameReducer(state, { type: 'NAVIGATE', route: 'evidence' });
  state = gameReducer(state, { type: 'SELECT_CARD', cardId: selectedCard });
  state = gameReducer(state, { type: 'PIN_CARDS', cardIds: ['accession'] });
  state = gameReducer(state, { type: 'SET_QUESTION', question: 'Previous unrelated draft' });
  return state;
}

describe('optional comparison of collected exhibits', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers all other held records without marking a correct answer or exposing uncollected options', async () => {
    const engine = await realCase();
    const initial = engine.getNotebook('arthur', null);
    const first = initial.cards[0];
    const html = renderEvidence(initial, first.id);
    expect(html).toContain('Compare exhibits');
    expect(html).toContain('id="exhibit-comparison-select"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('Choose another collected exhibit');
    expect(html).not.toContain('Put these records to');
    // Base UI Select renders options in a portal when opened, so verify the option list via the shared helper.
    const options = comparisonOptions(initial, first.id);
    expect(options.map(card => card.id)).not.toContain(first.id);
    expect(options).toEqual(initial.cards.slice(1));
    for (const card of initial.cards.slice(1)) {
      expect(comparisonPair(initial, first.id, card.id)).toEqual([first, card]);
    }
    for (const hidden of ['panel', 'alley', 'handoff', 'bulletin', 'correction']) {
      expect(options.map(card => card.id)).not.toContain(hidden);
    }
    expect(comparisonPair(initial, first.id, first.id)).toBeNull();
    expect(comparisonPair(initial, first.id, 'panel')).toBeNull();
    expect(renderPair(initial, first.id, 'panel')).toBe('');
    expect(renderEvidence(sampleNotebook(), 'accession')).not.toContain('Compare exhibits');
    // Filed evidence remains readable rather than creating a new admission requirement.
    expect(renderEvidence({ ...initial, filed: true }, first.id, true)).toContain('Compare exhibits');
  });

  it('renders both actual synchronized records, known timestamps and limits without asserting a finding', async () => {
    const engine = await realCase();
    for (const id of ['security', 'panel', 'alley']) engine.search(id);
    const notebook = engine.getNotebook('arthur', null);
    const html = renderPair(notebook, 'panel', 'alley');
    const pair = comparisonPair(notebook, 'panel', 'alley')!;
    for (const card of pair) {
      expect(html).toContain(escape(card.title));
      expect(html).toContain(escape(card.text));
      for (const fact of card.facts) expect(html).toContain(escape(fact));
      expect(html).toContain(escape(notebook.timeline.find(entry => entry.id === card.id)!.time));
    }
    expect(html).toContain('Shows an apprentice cuff, not a face.');
    expect(html).toContain('Exterior feed only; interior panel needs synced footage.');
    expect(html).toContain('Put these records to Arthur Bell');
    expect(html).toContain('nothing is sent yet');
    expect(html).not.toContain('Correct pair');
    expect(html).not.toContain('June Bell operated');
    const swapped = renderPair(notebook, 'alley', 'panel');
    expect(swapped.indexOf(escape(pair[1].title))).toBeLessThan(swapped.indexOf(escape(pair[0].title)));
    const unrelated = renderPair(notebook, 'accession', 'panel');
    expect(unrelated).toContain(escape(pair[0].text));
    expect(unrelated).not.toContain('Put these records to');
    expect(unrelated).toContain('Start question with both records');
    expect(unrelated).toContain('Start a draft for Arthur Bell with only these two exhibits');
    expect(unrelated).not.toContain('No contradiction');
    expect(unrelated).not.toContain('Unmatched');
    expect(renderPair(notebook, 'panel', 'alley', false, true)).toMatch(/<button(?=[^>]*aria-describedby="exhibit-pair-action-note")(?=[^>]*disabled="")[^>]*>/);
  });

  it('leaves private corrections readable in the private notebook and never creates an interview action', () => {
    const notebook = sampleNotebook();
    notebook.protected = true;
    notebook.cards.push(
      { id: 'correction', title: 'Confidential signed correction', text: 'Personnel record.', facts: [] },
      { id: 'panel', title: 'Panel record', text: 'Collected panel.', facts: [] },
      { id: 'alley', title: 'Exterior record', text: 'Collected exterior.', facts: [] },
    );
    const html = renderPair(notebook, 'correction', 'panel');
    expect(html).toContain('Personnel record.');
    expect(html).toContain('Private personnel record');
    expect(html).not.toContain('Put these records to');
    expect(html).not.toContain('Start question with both records');
    expect(getExhibitPairAction(notebook, 'correction', 'panel', 'arthur')).toBeNull();
    expect(renderPair(notebook, 'panel', 'alley', true)).not.toContain('Put these records to');
    expect(renderPair(notebook, 'accession', 'panel', true)).not.toContain('Start question with both records');
    expect(getExhibitPairAction({ ...notebook, filed: true }, 'panel', 'alley', 'arthur')).toBeNull();
  });

  it('prepares exact current custody Reply, independent of old pins, with genuine Blood admission and no operation', async () => {
    const engine = await realCase();
    engine.search('press');
    expect(getExhibitPairAction(engine.getNotebook('arthur', null), 'handoff', 'bulletin', 'arthur')).toBeNull();
    engine.search('clerk');
    const notebook = engine.getNotebook('arthur', null);
    const html = renderPair(notebook, 'handoff', 'bulletin');
    expect(html).toContain('07:42');
    expect(html).toContain('07:55 → 08:16');
    expect(html).toContain('Put these records to Mina Sato');
    expect(html).toContain('Prepare Reply');
    expect(html).not.toContain('sign-custody');

    let state = evidenceState(notebook, 'bulletin');
    const dispatch = (event: GameEvent) => {
      const next = gameReducer(state, event);
      if (next === state) return false;
      state = next;
      return true;
    };
    const before = state;
    const raw = engine.getState();
    const interview = vi.fn(async () => {});
    const operations = createGameOperations({
      readState: () => state, dispatch, getEngine: () => engine, interview, play: noop,
    });

    expect(dispatch({ type: 'PREPARE_EXHIBIT_PAIR', firstId: 'bulletin', secondId: 'handoff', expected: { kind: 'specific', witnessId: 'sato', mode: 'reply' } })).toBe(true);
    expect(state.route).toBe('witness');
    expect(state.witness).toBe('sato');
    expect(state.mode).toBe('reply');
    expect(state.pinned).toEqual(['bulletin', 'handoff']);
    expect(state.question).toBe('');
    expect(state.questionRevision).toBe(before.questionRevision + 1);
    expect(state.scrollResetToken).toBe(before.scrollResetToken + 1);
    expect(state.notebook).toBe(notebook);
    expect(state.activeOperationId).toBeNull();
    expect(state.asyncStatus).toBe('idle');
    expect(engine.getState()).toEqual(raw);
    expect(interview).not.toHaveBeenCalled();
    expect(canSendInterview(state)).toBe(true);
    const command: InterviewCommand = { mode: state.mode, id: state.witness,
      stance: state.stance, show: state.pinned, question: '', slot: '' };
    const context = engine.buildContext({ ...command, cards: command.show });
    expect(context.options.some(option => option.id === 'sign-custody')).toBe(true);
    expect(context.evidence.map(card => card.id).sort()).toEqual(['bulletin', 'handoff']);
    expect(await operations.execute({ kind: 'interview', command })).toBe(true);
    expect(interview).toHaveBeenCalledTimes(1);
  });

  it('prepares an editable Arthur Ask supported by both feeds, falling back only to an available mode', async () => {
    const engine = await realCase();
    for (const id of ['security', 'panel', 'alley']) engine.search(id);
    const notebook = engine.getNotebook('sato', null);
    const before = evidenceState(notebook, 'alley');
    const after = gameReducer(before, { type: 'PREPARE_EXHIBIT_PAIR', firstId: 'alley', secondId: 'panel', expected: { kind: 'specific', witnessId: 'arthur', mode: 'ask' } });
    expect(after.witness).toBe('arthur');
    expect(after.mode).toBe('ask');
    expect(after.question.trim()).not.toBe('');
    expect(after.pinned).toEqual(['alley', 'panel']);
    expect(after.notebook).toBe(before.notebook);
    expect(after.activeOperationId).toBeNull();
    const context = engine.buildContext({ mode: after.mode, id: after.witness, stance: after.stance,
      question: after.question, cards: after.pinned, slot: '' });
    expect(context.options.map(option => option.id)).toContain('admit-bypass');
    expect(context.evidence.map(card => card.id).sort()).toEqual(['alley', 'panel']);
    const edited = gameReducer(after, { type: 'SET_QUESTION', question: 'How did these two feeds line up?' });
    expect(edited.question).toBe('How did these two feeds line up?');
    expect(canSendInterview(edited)).toBe(true);
    const onlyQuestion: Notebook = { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'arthur' ? { ...w, modes: ['question'] } : w) };
    expect(getExhibitPairAction(onlyQuestion, 'panel', 'alley', 'arthur')?.mode).toBe('question');
    const locked: Notebook = { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'arthur' ? { ...w, available: false } : w) };
    expect(getExhibitPairAction(locked, 'panel', 'alley', 'arthur')).toBeNull();
  });

  it('prepares an arbitrary pair for the existing Ask witness without attributing meaning or keeping unrelated pins', async () => {
    const engine = await realCase();
    for (const id of ['maintenance', 'annex', 'crate-11', 'press', 'clerk']) engine.search(id);
    const notebook = engine.getNotebook('sato', null);
    const html = renderPair(notebook, 'seal', 'handoff', false, false, 'sato');
    expect(html).toContain('Start question with both records');
    expect(html).toContain('Start a draft for Mina Sato with only these two exhibits');
    expect(html).toContain('replaces your current question and attachments');
    expect(html).not.toContain('Put these records to');
    expect(html).not.toContain('Contradiction established');

    let before = evidenceState(notebook, 'seal');
    before = gameReducer(before, { type: 'SELECT_WITNESS', witnessId: 'sato' });
    before = gameReducer(before, { type: 'SET_MODE', mode: 'reply' });
    const prepare: GameEvent = { type: 'PREPARE_EXHIBIT_PAIR', firstId: 'seal', secondId: 'handoff',
      expected: { kind: 'generic', witnessId: 'sato', mode: 'ask' } };
    const after = gameReducer(before, prepare);
    expect(after.route).toBe('witness');
    expect(after.witness).toBe('sato');
    expect(after.mode).toBe('ask');
    expect(after.question).toBe('What can you tell me about these two exhibits?');
    expect(after.pinned).toEqual(['seal', 'handoff']);
    expect(after.notebook).toBe(before.notebook);
    expect(after.activeOperationId).toBeNull();
    expect(after.asyncStatus).toBe('idle');
    expect(canSendInterview(after)).toBe(true);
    const context = engine.buildContext({ mode: after.mode, id: after.witness, cards: after.pinned,
      stance: after.stance, slot: '', question: after.question });
    expect(context.evidence.map(card => card.id).sort()).toEqual(['handoff', 'seal']);
    expect(context.question).toBe(after.question);
    expect(gameReducer(before, { ...prepare, expected: { kind: 'specific', witnessId: 'sato', mode: 'ask' } })).toBe(before);
    expect(gameReducer(before, { ...prepare, expected: { kind: 'generic', witnessId: 'arthur', mode: 'ask' } })).toBe(before);
    expect(gameReducer(before, { ...prepare, expected: { kind: 'generic', witnessId: 'sato', mode: 'reply' } })).toBe(before);
    expect(renderPair(notebook, 'seal', 'handoff', false, false, 'june')).not.toContain('Start question with both records');
    expect(getExhibitPairAction(notebook, 'seal', 'handoff', 'june')).toBeNull();
    const wrongMode: Notebook = { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, modes: ['question'] } : w) };
    const unavailable = { ...before, notebook: wrongMode };
    expect(gameReducer(unavailable, prepare)).toBe(unavailable);
  });

  it('rejects stale routes/cards, arbitrary pairs, duplicates, blocked state and filed cases atomically', async () => {
    const engine = await realCase();
    for (const id of ['security', 'panel', 'alley']) engine.search(id);
    const notebook = engine.getNotebook('arthur', null);
    const state = evidenceState(notebook, 'panel');
    const prepare: GameEvent = { type: 'PREPARE_EXHIBIT_PAIR', firstId: 'panel', secondId: 'alley', expected: { kind: 'specific', witnessId: 'arthur', mode: 'ask' } };
    expect(gameReducer(state, { ...prepare, firstId: 'alley', secondId: 'panel' })).toBe(state);
    expect(gameReducer(state, { ...prepare, secondId: 'panel' })).toBe(state);
    expect(gameReducer(state, { ...prepare, secondId: 'handoff' })).toBe(state);
    expect(gameReducer(state, { ...prepare, secondId: 'accession' })).toBe(state);
    for (const invalid of [
      { ...state, route: 'witness' as const },
      { ...state, notebookRefreshRequired: true },
      { ...state, asyncStatus: 'interviewing' as const, activeOperationId: 1 },
      { ...state, notebook: { ...notebook, filed: true } },
      { ...state, notebook: { ...notebook, cards: notebook.cards.filter(card => card.id !== 'alley') } },
    ]) {
      expect(gameReducer(invalid, prepare)).toBe(invalid);
    }
  });
});
