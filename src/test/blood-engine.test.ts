import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import emptyPlinthCase from '@/data/empty-plinth.json';
import { openBloodWasm } from '@/lib/blood-engine';

const buildPath = (name: string) => fileURLToPath(new URL(`../../engine/build/${name}`, import.meta.url));

const nativeBin = () => buildPath(process.platform === 'win32' ? 'engine.exe' : 'engine');
const wasmBuffer = () => {
  const buf = readFileSync(buildPath('engine.wasm'));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
};

type Runner = (request: Record<string, unknown>, prefix?: string) => Record<string, any>;

const nativeRun: Runner = (request, prefix = '') => {
  const result = spawnSync(nativeBin(), [], {
    input: prefix + JSON.stringify(request),
    encoding: 'utf8',
    timeout: 10000,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
};

const firstBoard = {
  '1842-arthur': 'alley',
  '1842-carton': 'van',
  '1842-operator': 'inactive',
  '1844-arthur': 'panel',
  '1844-carton': 'threshold',
  '1844-operator': 'Arthur',
  '1846-arthur': 'inside',
  '1846-carton': 'inside',
  '1846-operator': 'inactive',
};

function verifyEmptyPlinth(run: Runner) {
  const send = (state: Record<string, any>, command: Record<string, unknown>) =>
    run({ case_file: emptyPlinthCase, state, command }, 'investigation\n');
  let state = run({ case_file: emptyPlinthCase, command: { op: 'start' } }, 'investigation\n');
  const act = (op: string, params: Record<string, unknown> = {}) => send(state, { op, ...params });
  const search = (id: string) => {
    const next = act('search', { id });
    expect(Array.isArray(next.evidence), next.error).toBe(true);
    state = next;
  };
  const commit = (
    mode: string,
    id: string,
    choice: string,
    cards: string[] = [],
    slot = '',
    extra: Record<string, unknown> = {},
  ) => {
    const next = act('commit', { mode, id, choice, cards, slot, ...extra });
    expect(Array.isArray(next.evidence), next.error).toBe(true);
    state = next;
  };

  expect(act('file', { findings: ['recovery'] }).error).toMatch(/does not establish/);
  expect(act('inspect', { id: 'seal' }).error).toMatch(/not in your notebook/);

  search('maintenance');
  search('annex');
  search('crate-11');
  // Probe filing eligibility on this snapshot; the terminal test below applies the state delta.
  const recovery = act('file', { findings: ['recovery'] });
  expect(recovery.filed).toBe(true);
  expect(recovery.headline[0]).toMatch(/physically verified/);
  expect(recovery.open).toEqual(['door', 'custody', 'motive']);
  expect(act('file', { findings: ['public-june'] }).error).toMatch(/does not establish/);

  search('security');
  search('panel');
  search('alley');
  expect(
    act('commit', {
      mode: 'reconstruct',
      id: 'arthur',
      choice: 'statement',
      cards: ['door'],
      placements: { fake: 'vault' },
    }).error,
  ).toMatch(/invalid slot/);
  expect(
    act('commit', {
      mode: 'reconstruct',
      id: 'arthur',
      choice: 'statement',
      cards: ['door'],
      placements: { ...firstBoard, '1844-arthur': 'alley' },
    }).error,
  ).toMatch(/impossible combination/);

  commit('reconstruct', 'arthur', 'statement', ['door'], '', { placements: firstBoard });
  expect(act('context', { mode: 'confront', id: 'arthur', cards: ['alley'], slot: '1844-operator' }).error).toMatch(
    /doesn't contradict/,
  );
  expect(
    act('context', { mode: 'confront', id: 'arthur', cards: ['panel', 'alley'], slot: '1844-operator' }).challenge,
  ).toMatch(/another person/);
  expect(act('commit', { mode: 'question', id: 'arthur', choice: 'invented', cards: ['door'] }).error).toMatch(
    /unavailable/,
  );
  expect(
    act('commit', {
      mode: 'confront',
      id: 'arthur',
      choice: 'ask-apprentice',
      cards: ['panel', 'alley'],
      slot: '1844-operator',
    }).error,
  ).toMatch(/must revise/);

  commit('confront', 'arthur', 'ask-apprentice', ['panel', 'alley'], '1844-operator', {
    placements: { '1844-operator': 'another person' },
  });
  const updatedBoard = { ...firstBoard, '1844-operator': 'another person' };
  expect(state.tips).toContain('ask-june');

  const followUp = 'Where exactly was the carton?';
  const context = act('context', { mode: 'ask', id: 'arthur', question: followUp });
  expect(context.question).toBe(followUp);
  expect(context.board).toEqual(updatedBoard);
  expect(context.evidence.map(({ id }: { id: string }) => id)).toEqual(['door', 'panel', 'alley']);

  commit('ask', 'arthur', 'statement', [], '', {
    question: followUp,
    answer: 'It was on the tailgate.',
    placements: { '1844-carton': 'tailgate' },
  });
  expect(state.statements.arthur.at(-1).board).toEqual({ ...updatedBoard, '1844-carton': 'tailgate' });
  expect(state.statements.arthur.at(-1).answer).toBe('It was on the tailgate.');
  expect(act('context', { mode: 'confront', id: 'arthur', cards: ['alley'], slot: '1844-carton' }).error).toMatch(
    /doesn't contradict/,
  );

  state = act('rewind', { id: 'arthur' });
  commit('reconstruct', 'arthur', 'statement', ['alley'], '', {
    placements: { ...firstBoard, '1844-arthur': 'alley', '1844-operator': 'another person', '1844-carton': 'tailgate' },
  });
  expect(state.statements.arthur.map(({ pass }: { pass: number }) => pass)).toEqual([1, 1, 1, 2]);
  expect(state.statements.arthur[0].board['1844-arthur']).not.toEqual(state.statements.arthur[3].board['1844-arthur']);
  expect(act('rewind', { id: 'arthur' }).error).toMatch(/once/);

  search('roster');
  expect(
    act('commit', { mode: 'question', id: 'june', choice: 'request-privacy', cards: ['apprentice-key'] }).error,
  ).toMatch(/unavailable/);
  commit('question', 'june', 'request-privacy', ['panel', 'alley']);
  const unaccepted = structuredClone(state);
  const filedWhileOfferPending = act('file', { findings: ['recovery'] });
  const closedWhileOfferPending = { ...state, ...filedWhileOfferPending.state_delta };
  expect(closedWhileOfferPending.offered).toBe(true);
  for (const op of ['accept', 'decline']) {
    expect(send(closedWhileOfferPending, { op })).toMatchObject({ code: 'case-closed' });
  }

  state = act('accept');
  expect(state.protected).toBe(true);
  expect(state.evidence).toContain('correction');
  expect(act('rewind', { id: 'june' }).error).toMatch(/prevents another pass/);
  expect(act('file', { findings: ['public-june'] }).error).toMatch(/promise/);
  expect(act('preview').private_note).toMatch(/private shift record/);
  const protectedFiling = act('file', { findings: ['recovery'] });
  expect(protectedFiling.private_note).toMatch(/private shift record/);
  expect(protectedFiling.headline.join('\n')).not.toMatch(/June Bell operated/);
  expect(send({ ...state, ...protectedFiling.state_delta }, { op: 'file', findings: ['public-june'] }))
    .toMatchObject({ code: 'case-closed' });

  state = unaccepted;
  state = act('decline');
  expect(state.protected).toBe(false);
  expect(state.evidence).not.toContain('correction');
  search('runner');
  expect(act('file', { findings: ['public-june'] }).filed).toBe(true);
  search('coat-rack');
  expect(act('file', { findings: ['door'] }).filed).toBe(true);

  search('press');
  search('clerk');
  expect(act('commit', { mode: 'reply', id: 'sato', choice: 'sign-custody', cards: ['handoff'] }).error).toMatch(
    /unavailable/,
  );
  commit('reply', 'sato', 'sign-custody', ['handoff', 'bulletin']);
  expect(act('file', { findings: ['custody'] }).headline.join('\n')).toMatch(/Signed admission/);
  expect(act('file', { findings: ['motive'] }).error).toMatch(/does not establish/);
  search('archive');
  search('donor');
  expect(act('file', { findings: ['motive'] }).filed).toBe(true);
}

function verifyFiledCase(run: Runner) {
  const send = (state: Record<string, unknown> | undefined, command: Record<string, unknown>) =>
    run({ case_file: emptyPlinthCase, ...(state === undefined ? {} : { state }), command }, 'investigation\n');
  const start = send(undefined, { op: 'start' });
  expect(send(start, { op: 'file', findings: ['recovery'] })).toMatchObject({ error: expect.stringMatching(/does not establish/) });
  expect(start.filed).toBe(false);

  let state = start;
  for (const id of ['maintenance', 'annex', 'crate-11']) {
    state = send(state, { op: 'search', id });
    expect(state.error).toBeUndefined();
  }
  const draft = send(state, { op: 'preview', findings: ['recovery'] });
  expect(draft.filed).toBe(false);
  const cardsBefore = send(state, { op: 'cards' });
  const leadsBefore = send(state, { op: 'leads' });
  const exhibitBefore = send(state, { op: 'inspect', id: 'seal' });
  const { state_delta: delta, ...report } = send(state, { op: 'file', findings: ['recovery'] });
  expect(delta).toEqual({ filed: true });
  expect(report.filed).toBe(true);
  expect(report.headline).toEqual(draft.headline);
  expect(report.available).toEqual(['recovery']);
  expect(report.open).toEqual(['door', 'custody', 'motive']);

  // Native dispatch is stateless; the caller applies the successful filing delta.
  const closed = { ...state, ...delta };
  const snapshot = structuredClone(closed);
  const blocked = [
    { op: 'search', id: 'security' },
    { op: 'context', mode: 'ask', id: 'arthur', question: 'Hello' },
    { op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', question: 'Hello', answer: 'Good morning.' },
    { op: 'commit', mode: 'reconstruct', id: 'arthur', choice: 'statement', placements: firstBoard },
    { op: 'rewind', id: 'arthur' },
    { op: 'accept' },
    { op: 'decline' },
    { op: 'file', findings: ['recovery'] },
  ];
  for (const command of blocked) {
    expect(send(closed, command), command.op).toEqual({
      code: 'case-closed',
      error: 'This case has been filed and closed. Start a new investigation to make changes.',
    });
    expect(closed).toEqual(snapshot);
  }

  expect(send(closed, { op: 'cards' })).toEqual(cardsBefore);
  expect(send(closed, { op: 'leads' })).toEqual(leadsBefore);
  expect(send(closed, { op: 'inspect', id: 'seal' })).toEqual(exhibitBefore);
  expect(send(closed, { op: 'inspect', id: 'door' })).toMatchObject({ error: expect.stringMatching(/not in your notebook/) });
  expect(send(closed, { op: 'preview', findings: ['recovery'] })).toEqual(draft);
  expect(closed).toEqual(snapshot);

  const replay = send(closed, { op: 'start' });
  expect(replay).toEqual(start);
  expect(send(replay, { op: 'search', id: 'security' }).evidence).toContain('door');
  expect(send(replay, { op: 'file', findings: ['recovery'] }).error).toMatch(/does not establish/);
}

function verifyCanonicalFormalAsk(run: Runner) {
  const send = (state: Record<string, unknown> | undefined, command: Record<string, unknown>) =>
    run({ case_file: emptyPlinthCase, ...(state === undefined ? {} : { state }), command }, 'investigation\n');
  const start = send(undefined, { op: 'start' });
  const security = send(start, { op: 'search', id: 'security' });
  const trace = emptyPlinthCase.witnesses.find(w => w.id === 'arthur')!.responses.find(t => t.id === 'trace-carton')!;
  const hold = emptyPlinthCase.witnesses.find(w => w.id === 'arthur')!.responses.find(t => t.id === 'hold-line')!;
  const question = 'Who brought the carton to the west door?';
  const contradiction = 'Nobody brought me a carton.';
  const formalAsk = { op: 'commit', mode: 'ask', id: 'arthur', choice: 'trace-carton', cards: ['door'], question, answer: contradiction };

  // Validate raw input even though an authorized formal answer stores the Blood-authored line.
  expect(send(security, { ...formalAsk, answer: 'x'.repeat(481) }).error).toMatch(/answer was too long/);
  const recorded = send(security, formalAsk);
  expect(recorded.error).toBeUndefined();
  expect(recorded.tips).toContain('ask-tom');
  expect(recorded.statements.arthur.at(-1)).toMatchObject({
    option: 'trace-carton', question, line: trace.line, answer: trace.line,
  });
  const context = send(recorded, { op: 'context', mode: 'ask', id: 'arthur', question: 'What next?' });
  expect(context.recent_turns).toEqual([{ question, answer: trace.line }]);
  expect(context.recent_dialogue).toEqual([`Q: ${question}\nA: ${trace.line}`]);
  expect(context.existing).toContain(trace.line);
  expect(JSON.stringify(context)).not.toContain(contradiction);

  // Ordinary generated speech remains genuine; a non-ask tactic has no additional model speech.
  const neutralQuestion = 'How are you?';
  const neutralAnswer = 'A little tired.';
  const neutral = send(recorded, {
    op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', question: neutralQuestion, answer: neutralAnswer,
  });
  expect(neutral.statements.arthur.at(-1)).toMatchObject({ line: '', answer: neutralAnswer });
  const nonAsk = send(start, {
    op: 'commit', mode: 'question', id: 'arthur', choice: 'hold-line', answer: contradiction,
  });
  expect(nonAsk.error).toBeUndefined();
  expect(nonAsk.statements.arthur.at(-1)).toMatchObject({ line: hold.line, answer: '' });
}

function verifyConfrontationChanges(run: Runner) {
  const send = (state: Record<string, unknown> | undefined, command: Record<string, unknown>) =>
    run({ case_file: emptyPlinthCase, ...(state === undefined ? {} : { state }), command }, 'investigation\n');
  let state = send(undefined, { op: 'start' });
  for (const id of ['security', 'panel', 'alley']) state = send(state, { op: 'search', id });
  const make = (placements: Record<string, string>, cards: string[] = []) =>
    send(state, { op: 'commit', mode: 'reconstruct', id: 'arthur', choice: 'statement', placements, cards });
  const operatorBoard = make({ ...firstBoard, '1844-arthur': 'alley', '1844-operator': 'inactive' });
  const operatorChallenge = { mode: 'confront', id: 'arthur', slot: '1844-operator', cards: ['panel', 'alley'] };
  const commitOperator = (placements: Record<string, string>) =>
    send(operatorBoard, { op: 'commit', ...operatorChallenge, choice: 'ask-apprentice', placements });
  const opContext = send(operatorBoard, { op: 'context', ...operatorChallenge });
  expect(opContext.required_slot).toBe('1844-operator');
  expect(opContext.slots).toEqual({
    '1844-operator': ['another person', 'unknown'],
    '1844-carton': ['tailgate'],
  });
  expect(Object.keys(opContext.board)).toHaveLength(9);
  expect(commitOperator({ '1844-operator': 'another person', '1846-operator': 'Arthur' })).toMatchObject({ code: 'invalid-confront-change' });
  expect(commitOperator({ '1844-operator': 'another person', '1846-operator': 'unknown' })).toMatchObject({ code: 'invalid-confront-change' });
  expect(commitOperator({ '1844-operator': 'another person', '1844-carton': 'inside' })).toMatchObject({ code: 'invalid-confront-change' });
  expect(commitOperator({ '1844-operator': 'inactive' })).toMatchObject({ code: 'invalid-confront-change' });
  expect(commitOperator({ '1844-carton': 'tailgate' }).error).toMatch(/must revise/);
  expect(commitOperator({ '1844-operator': 'another person' }).statements.arthur.at(-1).board)
    .toEqual({ ...operatorBoard.statements.arthur.at(-1).board, '1844-operator': 'another person' });
  expect(commitOperator({ '1844-operator': 'another person', '1844-carton': 'tailgate' }).statements.arthur.at(-1).board)
    .toEqual({ ...operatorBoard.statements.arthur.at(-1).board, '1844-operator': 'another person', '1844-carton': 'tailgate' });

  // Previously shown panel proof does not authorize an independently changed operator in this confrontation.
  const priorPanel = make({ ...firstBoard, '1844-operator': 'inactive' }, ['panel']);
  const locationChallenge = { mode: 'confront', id: 'arthur', slot: '1844-arthur', cards: ['alley'] };
  const commitLocation = (from: Record<string, unknown>, placements: Record<string, string>, cards = ['alley']) =>
    send(from, { op: 'commit', ...locationChallenge, cards, choice: 'trace-carton', placements });
  const currentOnly = send(priorPanel, { op: 'context', ...locationChallenge });
  expect(currentOnly.evidence.map(({ id }: { id: string }) => id)).toContain('panel');
  expect(currentOnly.slots).not.toHaveProperty('1844-operator');
  expect(commitLocation(priorPanel, { '1844-arthur': 'alley', '1844-operator': 'another person' })).toMatchObject({ code: 'invalid-confront-change' });
  expect(commitLocation(priorPanel, { '1844-arthur': 'alley', '1844-operator': 'unknown' })).toMatchObject({ code: 'invalid-confront-change' });
  expect(commitLocation(priorPanel, { '1844-arthur': 'alley' }).statements.arthur.at(-1).board['1844-arthur']).toBe('alley');

  // A paired withdrawal is possible only when the actual selected correction creates the physical conflict.
  const coupled = make(firstBoard);
  const pairContext = send(coupled, { op: 'context', ...locationChallenge });
  expect(pairContext.slots['1844-arthur']).toEqual(['alley', 'unknown']);
  expect(pairContext.slots['1844-operator']).toEqual(['unknown']);
  expect(commitLocation(coupled, { '1844-arthur': 'alley' })).toMatchObject({ code: 'panel-conflict' });
  expect(commitLocation(coupled, { '1844-arthur': 'alley', '1844-operator': 'unknown' }).statements.arthur.at(-1).board)
    .toEqual({ ...firstBoard, '1844-arthur': 'alley', '1844-operator': 'unknown' });
  expect(commitLocation(coupled, { '1844-arthur': 'unknown', '1844-operator': 'unknown' })).toMatchObject({ code: 'invalid-confront-change' });
  expect(commitLocation(coupled, { '1844-arthur': 'unknown' }).statements.arthur.at(-1).board)
    .toEqual({ ...firstBoard, '1844-arthur': 'unknown' });
  const completePair = send(coupled, { op: 'context', ...locationChallenge, cards: ['panel', 'alley'] });
  expect(completePair.slots['1844-operator']).toEqual(['another person', 'unknown']);
  expect(commitLocation(coupled, { '1844-arthur': 'alley', '1844-operator': 'another person' }, ['panel', 'alley']).statements.arthur.at(-1).board)
    .toEqual({ ...firstBoard, '1844-arthur': 'alley', '1844-operator': 'another person' });

  // The narrow confrontation DTO must not restrict reconstruction or ordinary question modes.
  expect(Object.keys(send(state, { op: 'context', mode: 'reconstruct', id: 'arthur' }).slots)).toHaveLength(9);
  expect(Object.keys(send(operatorBoard, { op: 'context', mode: 'ask', id: 'arthur', question: 'What next?' }).slots)).toHaveLength(9);
}

describe('Blood engine (Native + WebAssembly)', () => {
  it('passes Empty Plinth rules on the native engine', () => {
    verifyEmptyPlinth(nativeRun);
  });

  it('passes Empty Plinth rules on engine.wasm', async () => {
    const run = await openBloodWasm(wasmBuffer());
    verifyEmptyPlinth((req, prefix) => run(req, prefix));
  });

  it('closes a partial filing and permits read-only review and independent replay on the native engine', () => {
    verifyFiledCase(nativeRun);
  });

  it('closes a partial filing and permits read-only review and independent replay on engine.wasm', async () => {
    const run = await openBloodWasm(wasmBuffer());
    verifyFiledCase((req, prefix) => run(req, prefix));
  });

  it('records canonical authored spoken tactics and genuine neutral speech in native Blood', () => {
    verifyCanonicalFormalAsk(nativeRun);
  });

  it('records canonical authored spoken tactics and genuine neutral speech in Blood WASM', async () => {
    const run = await openBloodWasm(wasmBuffer());
    verifyCanonicalFormalAsk((req, prefix) => run(req, prefix));
  });

  it('limits confrontation cochanges to current proof or necessary paired withdrawal in native Blood', () => {
    verifyConfrontationChanges(nativeRun);
  });

  it('limits confrontation cochanges to current proof or necessary paired withdrawal in Blood WASM', async () => {
    const run = await openBloodWasm(wasmBuffer());
    verifyConfrontationChanges((req, prefix) => run(req, prefix));
  });
});
