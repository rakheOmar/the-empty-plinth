import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import { getExhibitPairAction } from '@/lib/evidence-comparison';
import { getCustodyReplyGuidance, isCustodyReplyReady } from '@/lib/investigation-guidance';
import { prepareTestimony, witnessCommit } from '@/lib/testimony-policy';
import { canExecuteInterview, canSendInterview, createInitialState, gameReducer } from '@/state/game-machine';
import type { InterviewCommand } from '@/types/game';

const cards = ['handoff', 'bulletin'];
const reply: InterviewCommand = { mode: 'reply', id: 'sato', stance: 'press', show: cards, slot: '', question: '' };
const context = (engine: BloodEngine) => engine.buildContext({ mode: reply.mode, id: reply.id, cards: reply.show, stance: reply.stance, slot: reply.slot, question: reply.question });

async function realCase(collect = true) {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  vi.stubGlobal('fetch', async () => new Response(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)));
  const engine = await createBloodEngine();
  if (collect) {
    engine.search('press');
    engine.search('clerk');
  }
  return engine;
}

function commitFixture(engine: BloodEngine, choice: string) {
  const ctx = context(engine);
  expect(ctx.options.map(option => option.id)).toContain(choice);
  const parsed = prepareTestimony(ctx).parse(JSON.stringify({ option: choice, placements: {} }));
  engine.commit(witnessCommit(reply, ctx, parsed));
}

function modes(engine: BloodEngine) {
  return engine.getNotebook('sato', null).witnesses.find(witness => witness.id === 'sato')!.modes;
}

describe('actual Blood custody right-of-reply availability', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('retires an exhausted reply but preserves other interview modes and immutable public proof', async () => {
    const engine = await realCase();
    expect(context(engine).options.map(option => option.id)).toEqual(['dispute-custody', 'sign-custody', 'delay-only']);
    expect(modes(engine)).toContain('reply');
    commitFixture(engine, 'dispute-custody');
    expect(modes(engine)).toContain('reply');
    commitFixture(engine, 'delay-only');
    expect(modes(engine)).toContain('reply');
    const before = engine.getNotebook('sato', null);
    let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: before });
    state = gameReducer(state, { type: 'SELECT_WITNESS', witnessId: 'sato' });
    state = gameReducer(state, { type: 'SET_MODE', mode: 'reply' });
    state = gameReducer(state, { type: 'PIN_CARDS', cardIds: cards });
    expect(canSendInterview(state)).toBe(true);
    state = gameReducer(state, { type: 'START_OPERATION', id: 1, request: { kind: 'interview', command: reply } });
    commitFixture(engine, 'sign-custody');
    const snapshot = structuredClone(engine.getState());
    expect(() => context(engine)).toThrow(/No new testimony is available/);
    const after = engine.getNotebook('sato', null);
    expect(after.witnesses.find(witness => witness.id === 'sato')).toMatchObject({ signed: true, canRewind: false, modes: ['ask', 'question'] });
    expect(getCustodyReplyGuidance(after, 'sato', cards)).toBeNull();
    expect(isCustodyReplyReady(after, 'sato', cards)).toBe(false);
    expect(getExhibitPairAction(after, cards[0], cards[1], 'sato')).toMatchObject({ mode: 'ask' });
    state = gameReducer(state, { type: 'OP_SUCCEEDED', id: 1, notebook: after });
    expect(state.mode).toBe('ask');
    expect(state.pinned).toEqual(cards);
    expect(canExecuteInterview(state, reply)).toBe(false);
    expect(gameReducer(state, { type: 'START_OPERATION', id: 2, request: { kind: 'interview', command: reply } })).toBe(state);
    expect(canExecuteInterview(state, { ...reply, mode: 'ask', question: 'What happened to the custody paperwork?' })).toBe(true);
    expect(canExecuteInterview(state, { ...reply, mode: 'question' })).toBe(true);
    expect(engine.getState()).toEqual(snapshot);
    expect(engine.preview(['custody']).headline?.join('\n')).toContain('Signed admission');
  });

  it('restores the real authorized reply options in a fresh unsigned pass', async () => {
    const engine = await realCase();
    commitFixture(engine, 'dispute-custody');
    commitFixture(engine, 'delay-only');
    expect(context(engine).options.map(option => option.id)).toEqual(['sign-custody']);
    expect(modes(engine)).toContain('reply');
    engine.rewind('sato');
    const notebook = engine.getNotebook('sato', null);
    expect(notebook.witnesses.find(witness => witness.id === 'sato')).toMatchObject({ pass: 2, signed: false, canRewind: false });
    expect(context(engine).options.map(option => option.id)).toEqual(['dispute-custody', 'sign-custody', 'delay-only']);
    expect(modes(engine)).toContain('reply');
    expect(isCustodyReplyReady(notebook, 'sato', cards)).toBe(true);
  });

  it('matches actual context when records are collected and reply tactics are consumed through other modes', async () => {
    const engine = await realCase(false);
    expect(modes(engine)).not.toContain('reply');
    engine.search('press');
    expect(modes(engine)).not.toContain('reply');
    engine.search('clerk');
    expect(modes(engine)).toContain('reply');
    engine.commit({ op: 'commit', mode: 'question', id: 'sato', cards: ['bulletin'], stance: 'press', choice: 'dispute-custody' });
    expect(context(engine).options.map(option => option.id)).toEqual(['sign-custody', 'delay-only']);
    expect(modes(engine)).toContain('reply');
    engine.commit({ op: 'commit', mode: 'question', id: 'sato', cards, stance: 'press', choice: 'sign-custody' });
    expect(context(engine).options.map(option => option.id)).toEqual(['delay-only']);
    expect(modes(engine)).toContain('reply');
    expect(engine.getNotebook('arthur', null).witnesses.find(witness => witness.id === 'sato')?.modes).toContain('reply');
    engine.commit({ op: 'commit', mode: 'ask', id: 'arthur', cards: [], stance: 'press', choice: 'statement', question: 'Hello', answer: 'Good morning.' });
    expect(modes(engine)).toContain('reply');
    commitFixture(engine, 'delay-only');
    expect(() => context(engine)).toThrow(/No new testimony is available/);
    expect(modes(engine)).not.toContain('reply');
    expect(modes(engine)).not.toContain('reply');
    expect(engine.getNotebook('arthur', null).witnesses.find(witness => witness.id === 'sato')?.modes).not.toContain('reply');
  });
});
