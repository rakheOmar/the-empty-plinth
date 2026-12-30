import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CompareView } from '@/components/CompareView';
import { createBloodEngine } from '@/lib/blood-engine';
import { repeatablePassQuestions } from '@/lib/pass-comparison';
import { canSendInterview, createInitialState, gameReducer, type GameEvent } from '@/state/game-machine';
import type { Notebook, Testimony } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const question = 'Why were you outside, and what was in the carton?';
const record = (pass: number, data: Partial<Testimony> = {}): Testimony => ({
  witness: 'arthur', pass, question, answer: 'Tom left a carton for this morning.', shown: ['accession'], board: {}, ...data,
});

function fixture() {
  const notebook = sampleNotebook();
  notebook.witnesses[0].pass = 2;
  notebook.transcript.arthur = [record(1)];
  return notebook;
}

function render(notebook: Notebook, busy = false, closed = false) {
  const onPrepareSameQuestion = vi.fn();
  const html = renderToStaticMarkup(createElement(CompareView, {
    notebook, witness: 'arthur', busy, closed, onOpenBoard: vi.fn(), onRequestRewind: vi.fn(), onPrepareSameQuestion,
  }));
  expect(onPrepareSameQuestion).not.toHaveBeenCalled();
  return html;
}

function stateFor(notebook: Notebook) {
  let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
  state = gameReducer(state, { type: 'NAVIGATE', route: 'compare' });
  state = gameReducer(state, { type: 'SET_QUESTION', question: 'Unsent previous draft.' });
  return gameReducer(state, { type: 'PIN_CARDS', cardIds: ['accession'] });
}

describe('optional pass question preparation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('offers only a unique unpaired actual first-pass question to an unsigned second-pass witness', () => {
    const notebook = fixture();
    expect(repeatablePassQuestions(notebook, 'arthur').get(0)).toEqual({ position: 0, question });
    const html = render(notebook);
    expect(html).toContain('Prepare same question from Pass 1, record 1');
    expect(html).toContain('with this exact question and no exhibits');
    expect(html).toContain('nothing is sent.');
    expect(render(notebook, true)).toMatch(/<button(?=[^>]*disabled="")(?=[^>]*aria-label="Prepare same question from Pass 1, record 1")[^>]*>/);
    expect(render(notebook, false, true)).not.toContain('Prepare same question');
    notebook.transcript.arthur.push(record(2, { question: '  WHY WERE YOU OUTSIDE, AND WHAT WAS IN THE CARTON! ' }));
    expect(repeatablePassQuestions(notebook, 'arthur').size).toBe(0);
    expect(render(notebook)).not.toContain('Prepare same question');
    notebook.transcript.arthur = [record(1), record(1)];
    expect(repeatablePassQuestions(notebook, 'arthur').size).toBe(0);
    notebook.transcript.arthur = [record(1, { question: '', line: 'Formal statement.' })];
    expect(repeatablePassQuestions(notebook, 'arthur').size).toBe(0);
  });

  it('revalidates source, scope, pass, privacy, budget and stale state before navigating', () => {
    const notebook = fixture();
    const state = stateFor(notebook);
    const expected = { position: 0, question };
    const event = { type: 'PREPARE_PASS_QUESTION', witnessId: 'arthur', expected } as const satisfies GameEvent;
    const next = gameReducer(state, event);
    expect(next.route).toBe('witness');
    expect(next.witness).toBe('arthur');
    expect(next.mode).toBe('ask');
    expect(next.question).toBe(question);
    expect(next.questionRevision).toBe(state.questionRevision + 1);
    expect(next.pinned).toEqual([]);
    expect(next.notebook).toBe(state.notebook);
    expect(next.scrollResetToken).toBe(state.scrollResetToken + 1);
    expect(next.activeOperationId).toBeNull();
    expect(next.asyncStatus).toBe('idle');
    expect(next.confirmModal).toBeNull();
    expect(canSendInterview(next)).toBe(true);
    expect(gameReducer(next, event)).toBe(next);
    expect(gameReducer(state, { ...event, witnessId: 'sato' })).toBe(state);
    expect(gameReducer(state, { ...event, expected: { position: 0, question: 'Stale text' } })).toBe(state);
    expect(gameReducer(state, { ...event, expected: { position: 1, question } })).toBe(state);
    const busy = { ...state, asyncStatus: 'interviewing' as const };
    expect(gameReducer(busy, event)).toBe(busy);
    const invalidBooks: Notebook[] = [
      { ...notebook, filed: true },
      { ...notebook, offered: true },
      { ...notebook, signed: ['arthur'] },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'arthur' ? { ...w, pass: 1 } : w) },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'arthur' ? { ...w, signed: true } : w) },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'arthur' ? { ...w, available: false } : w) },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'arthur' ? { ...w, modes: [] } : w) },
      { ...notebook, transcript: { ...notebook.transcript, arthur: [record(1, { shown: ['correction'] })] } },
      { ...notebook, transcript: { ...notebook.transcript, arthur: [record(1, { shown: ['unknown'] })] } },
      { ...notebook, transcript: { ...notebook.transcript, arthur: [record(1, { answer: '' })] } },
      { ...notebook, transcript: { ...notebook.transcript, arthur: [record(1, { question: '😀'.repeat(130) })] } },
    ];
    for (const invalid of invalidBooks) {
      expect(repeatablePassQuestions(invalid, 'arthur').size).toBe(0);
      const stale = { ...state, notebook: invalid };
      expect(gameReducer(stale, event)).toBe(stale);
    }
    const protectedJune = {
      ...notebook, protected: true,
      witnesses: notebook.witnesses.map(w => w.id === 'june' ? { ...w, pass: 2, available: true } : w),
      transcript: { ...notebook.transcript, june: [record(1, { witness: 'june' })] },
    };
    expect(repeatablePassQuestions(protectedJune, 'june').size).toBe(0);
  });

  it('prepares exact prior wording from a real WASM second pass without modifying the engine or starting an operation', async () => {
    const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
    const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    vi.stubGlobal('fetch', async () => new Response(bytes));
    const engine = await createBloodEngine();
    for (const lead of ['security', 'panel', 'alley']) engine.search(lead);
    engine.commit({ op: 'commit', mode: 'ask', id: 'arthur', stance: 'reassure', cards: ['alley', 'panel'],
      question, choice: 'trace-carton', answer: 'Tom left a carton for this morning.' });
    expect(repeatablePassQuestions(engine.getNotebook('arthur', null), 'arthur').size).toBe(0);
    engine.search('coat-rack');
    engine.rewind('arthur');
    const notebook = engine.getNotebook('arthur', null);
    const raw = structuredClone(engine.getState());
    const expected = repeatablePassQuestions(notebook, 'arthur').get(0)!;
    expect(expected.question).toBe(question);
    const state = stateFor(notebook);
    const drafted = gameReducer(state, { type: 'PREPARE_PASS_QUESTION', witnessId: 'arthur', expected });
    expect(drafted.question).toBe(question);
    expect(drafted.pinned).toEqual([]);
    expect(drafted.notebook).toBe(state.notebook);
    expect(drafted.asyncStatus).toBe('idle');
    expect(drafted.activeOperationId).toBeNull();
    expect(engine.getState()).toEqual(raw);
    expect(notebook.witnesses.find(w => w.id === 'arthur')?.pass).toBe(2);
  });
});
