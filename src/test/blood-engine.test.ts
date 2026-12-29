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

  state = act('accept');
  expect(state.protected).toBe(true);
  expect(state.evidence).toContain('correction');
  expect(act('rewind', { id: 'june' }).error).toMatch(/prevents another pass/);
  expect(act('file', { findings: ['public-june'] }).error).toMatch(/promise/);
  expect(act('preview').private_note).toMatch(/private shift record/);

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

describe('Blood engine (Native + WebAssembly)', () => {
  it('passes Empty Plinth rules on native engine.exe', () => {
    verifyEmptyPlinth(nativeRun);
  });

  it('passes Empty Plinth rules on engine.wasm', async () => {
    const run = await openBloodWasm(wasmBuffer());
    verifyEmptyPlinth((req, prefix) => run(req, prefix));
  });
});
