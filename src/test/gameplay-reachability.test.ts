import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import { resolveLeadStatus, collectedGateSources } from '@/lib/lead-gates';
import { challengeEvidence, draftBoardProblem, startChallenge, finishChallenge, nextSupportedChallenge } from '@/lib/board-proof';
import { ALL_SLOT_IDS } from '@/lib/constants';
import type { BoardPlacements, EngineListItem, EngineState, Notebook, Report } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const bytes = () => {
  const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
};

function makeNotebook(state: EngineState): Notebook {
  return {
    ...sampleNotebook(),
    tips: state.tips ?? [],
    cards: caseFile.cards.filter(card => state.evidence?.includes(card.id)).map(card => ({
      id: card.id, title: card.title, text: card.text,
      facts: Object.entries(card.facts ?? {}).map(([slot, value]) => slot + ': ' + value),
    })),
  };
}

describe('documentary recovery and verification', () => {
  it('explores every reachable offline search state and every gate without a model or rewind', async () => {
    const run = await openBloodWasm(bytes());
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      run<T>({ case_file: caseFile, state, command }, 'investigation\n');

    const initial = send<EngineState>(undefined, { op: 'start' });
    const queue: { state: EngineState; path: string[] }[] = [{ state: initial, path: [] }];
    const key = (state: EngineState) => JSON.stringify([
      [...(state.evidence ?? [])].sort(),
      [...(state.leads ?? [])].sort(),
    ]);
    const seen = new Set([key(initial)]);
    const shortest: Record<string, string[]> = {};
    const terminal: string[][] = [];
    let edges = 0;
    let gatedEdges = 0;

    for (let index = 0; index < queue.length; index++) {
      const { state, path } = queue[index];
      const open = send<EngineListItem[]>(state, { op: 'leads' });
      const report = send<Report>(state, { op: 'preview' });
      const notebook = makeNotebook(state);
      const ready = report.available ?? [];
      ready.forEach(id => { shortest[id] ??= path; });
      if (open.length === 0) terminal.push(ready);
      for (const lead of open) {
        const { gate } = resolveLeadStatus(lead.id, notebook);
        if (lead.id === 'panel' || lead.id === 'annex') expect(gate).toBeNull();
        if (gate) {
          gatedEdges++;
          expect(gate.options.some(option => gate.validate(option.id, notebook)), lead.id + ' after ' + path.join(',')).toBe(true);
          expect(collectedGateSources(gate, notebook).length).toBeGreaterThan(0);
        }
        const next = send<EngineState>(state, { op: 'search', id: lead.id });
        expect(next.error).toBeUndefined();
        edges++;
        const id = key(next);
        if (!seen.has(id)) {
          seen.add(id);
          queue.push({ state: next, path: [...path, lead.id] });
        }
      }
    }

    expect(seen.size).toBe(408);
    expect(edges).toBe(1372);
    expect(gatedEdges).toBeGreaterThan(0);
    expect(terminal).toEqual([['recovery', 'door', 'public-june', 'custody', 'motive']]);
    expect(shortest).toEqual({
      custody: ['press', 'clerk'],
      recovery: ['maintenance', 'annex', 'crate-11'],
      door: ['security', 'panel', 'alley', 'coat-rack'],
      motive: ['press', 'clerk', 'archive', 'donor'],
      'public-june': ['security', 'panel', 'alley', 'roster', 'runner'],
    });
  }, 30000);

  it('allows direct inspection and candidate-crate search only after their actual source leads, without an early finding', async () => {
    const run = await openBloodWasm(bytes());
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      run<T>({ case_file: caseFile, state, command }, 'investigation\n');
    const start = send<EngineState>(undefined, { op: 'start' });
    const open = (state: EngineState) => send<EngineListItem[]>(state, { op: 'leads' }).map(lead => lead.id);
    const available = (state: EngineState) => send<Report>(state, { op: 'preview' }).available;
    expect(open(start)).not.toContain('panel');
    expect(open(start)).not.toContain('annex');
    expect(send<EngineState>(start, { op: 'search', id: 'panel' }).error).toMatch(/not an active lead/);
    expect(send<EngineState>(start, { op: 'search', id: 'annex' }).error).toMatch(/not an active lead/);

    const withDoor = send<EngineState>(start, { op: 'search', id: 'security' });
    expect(open(withDoor)).toContain('panel');
    expect(open(withDoor)).not.toContain('annex');
    expect(resolveLeadStatus('panel', makeNotebook(withDoor)).gate).toBeNull();
    const inspected = send<EngineState>(withDoor, { op: 'search', id: 'panel' });
    expect(inspected.error).toBeUndefined();
    expect(inspected.evidence?.filter(id => !withDoor.evidence?.includes(id))).toEqual(['panel']);
    expect(makeNotebook(inspected).cards.find(card => card.id === 'panel')?.text).toMatch(/apprentice cuff but no face/);
    expect(available(inspected)).not.toContain('door');
    expect(available(inspected)).not.toContain('public-june');

    const withTransfer = send<EngineState>(start, { op: 'search', id: 'maintenance' });
    expect(open(withTransfer)).toContain('annex');
    expect(open(withTransfer)).not.toContain('panel');
    expect(open(withTransfer)).not.toContain('crate-11');
    expect(resolveLeadStatus('annex', makeNotebook(withTransfer)).gate).toBeNull();
    const withCrates = send<EngineState>(withTransfer, { op: 'search', id: 'annex' });
    expect(withCrates.error).toBeUndefined();
    expect(withCrates.evidence?.filter(id => !withTransfer.evidence?.includes(id))).toEqual(['crates']);
    expect(available(withCrates)).not.toContain('recovery');
    expect(open(withCrates)).toContain('crate-11');
    const notebook = makeNotebook(withCrates);
    const gate = resolveLeadStatus('crate-11', notebook).gate!;
    expect(collectedGateSources(gate, notebook).map(card => card.id)).toEqual(['accession', 'transfer', 'crates']);
    expect(gate.validate('crate-11', notebook)).toBe(true);
    expect(gate.validate('crate-14', notebook)).toBe(false);
    expect(gate.validate('crate-19', notebook)).toBe(false);
    const withSeal = send<EngineState>(withCrates, { op: 'search', id: 'crate-11' });
    expect(available(withSeal)).toContain('recovery');
  });

  it('lets the runner deduction guide a search, not substitute for independent identification', async () => {
    const run = await openBloodWasm(bytes());
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      run<T>({ case_file: caseFile, state, command }, 'investigation\n');
    const started = send<EngineState>(undefined, { op: 'start' });
    const door = send<EngineState>(started, { op: 'search', id: 'security' });
    const panel = send<EngineState>(door, { op: 'search', id: 'panel' });
    const key = send<EngineState>(panel, { op: 'search', id: 'roster' });
    const open = (state: EngineState) => send<EngineListItem[]>(state, { op: 'leads' }).map(lead => lead.id);
    const available = (state: EngineState) => send<Report>(state, { op: 'preview' }).available;
    expect(open(key)).not.toContain('runner');
    expect(send<EngineState>(key, { op: 'search', id: 'runner' }).error).toMatch(/not an active lead/);

    const joined = send<EngineState>(key, { op: 'search', id: 'alley' });
    expect(open(joined)).toContain('runner');
    const notebook = makeNotebook(joined);
    const gate = resolveLeadStatus('runner', notebook).gate!;
    expect(collectedGateSources(gate, notebook).map(card => card.id)).toEqual(['apprentice-key', 'door', 'panel', 'alley']);
    expect(gate.validate('1834', notebook)).toBe(true);
    expect(gate.validate('1800', notebook)).toBe(false);
    expect(gate.validate('0740', notebook)).toBe(false);
    expect(available(joined)).not.toContain('public-june');
    const corroborated = send<EngineState>(joined, { op: 'search', id: 'runner' });
    expect(corroborated.evidence?.filter(id => !joined.evidence?.includes(id))).toEqual(['runner']);
    expect(available(corroborated)).toContain('public-june');
  });

  it('preserves witness tip shortcuts and the handoff-based Annex route', async () => {
    const run = await openBloodWasm(bytes());
    const send = (state: EngineState | undefined, command: Record<string, unknown>) =>
      run<EngineState>({ case_file: caseFile, state, command }, 'investigation\n');

    const start = send(undefined, { op: 'start' });
    const withDoor = send(start, { op: 'search', id: 'security' });
    const withArthur = send(withDoor, { op: 'commit', id: 'arthur', mode: 'question', cards: ['door'], choice: 'trace-carton' });
    expect(withArthur.error).toBeUndefined();
    expect(resolveLeadStatus('coat-rack', makeNotebook(withArthur)).gate).toBeNull();
    expect(send(withArthur, { op: 'search', id: 'coat-rack' }).evidence).toContain('urn');

    const withPress = send(start, { op: 'search', id: 'press' });
    const gate = resolveLeadStatus('clerk', makeNotebook(withPress)).gate!;
    expect(gate.validate('bulletin', makeNotebook(withPress))).toBe(true);
    expect(gate.validate('transfer', makeNotebook(withPress))).toBe(false);
    const withHandoff = send(withPress, { op: 'search', id: 'clerk' });
    expect(resolveLeadStatus('crate-11', makeNotebook(withHandoff)).gate).toBeNull();
    expect(send(withHandoff, { op: 'search', id: 'crate-11' }).evidence).toContain('seal');
  });
});

describe('board evidence guidance', () => {
  it('requires the joint feeds, preserves unknown placements and agrees with the real Blood challenge check', async () => {
    const run = await openBloodWasm(bytes());
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      run<T>({ case_file: caseFile, state, command }, 'investigation\n');

    let state = send<EngineState>(undefined, { op: 'start' });
    for (const id of ['security', 'alley', 'panel']) state = send<EngineState>(state, { op: 'search', id });
    const slots = Object.fromEntries(ALL_SLOT_IDS.map(slot => [slot, 'unknown'])) as BoardPlacements;
    let checked = 0;
    for (const slot of ALL_SLOT_IDS) {
      for (const value of caseFile.slots[slot]) {
        const board = { ...slots, [slot]: value };
        const recorded = send<EngineState>(state, {
          op: 'commit', mode: 'reconstruct', id: 'arthur', choice: 'statement', cards: [], placements: board,
        });
        expect(recorded.error).toBeUndefined();
        for (const pinned of [[], ['alley'], ['panel'], ['panel', 'alley']]) {
          const notebook = { ...makeNotebook(recorded), board };
          const proof = challengeEvidence(notebook, slot, pinned);
          const ctx = send<{ challenge?: string; error?: string }>(recorded, {
            op: 'context', id: 'arthur', mode: 'confront', slot, cards: pinned,
          });
          expect(proof.ready, JSON.stringify({ slot, value, pinned })).toBe(Boolean(ctx.challenge && !ctx.error));
          checked++;
        }
      }
    }
    expect(checked).toBe(164);
  });

  it('does not claim proof from an uncollected supporting card or attach it to the board', () => {
    const notebook = makeNotebook({ evidence: ['alley'] });
    notebook.board = { '1844-operator': 'Arthur' };
    const proof = challengeEvidence(notebook, '1844-operator', ['alley']);
    expect(proof.cards.map(card => card.id)).toEqual(['alley']);
    expect(proof.hasProof).toBe(false);
    expect(proof.ready).toBe(false);
  });

  it('explains impossible and contradicted drafts without inventing a witness statement', () => {
    const notebook = makeNotebook({ evidence: ['alley', 'panel'] });
    expect(draftBoardProblem(notebook, { '1844-arthur': 'alley', '1844-operator': 'Arthur' }, [])).toMatch(/cannot hold/);
    const draft = { '1844-operator': 'Arthur' } as const;
    expect(draftBoardProblem(notebook, draft, ['alley'])).toBeNull();
    expect(draftBoardProblem(notebook, draft, ['alley', 'panel'])).toMatch(/Synchronized exterior footage/);
    expect(draftBoardProblem(notebook, { '1844-operator': 'unknown' }, ['alley', 'panel'])).toBeNull();
  });
});

describe('challenge result provenance', () => {
  it('reports a real WASM revision immediately, selects only a supported next challenge, and detects no new turn', async () => {
    const run = await openBloodWasm(bytes());
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      run<T>({ case_file: caseFile, state, command }, 'investigation\n');
    let state = send<EngineState>(undefined, { op: 'start' });
    for (const id of ['security', 'panel', 'alley']) state = send<EngineState>(state, { op: 'search', id });
    const board: BoardPlacements = {
      '1842-arthur': 'alley', '1842-carton': 'van', '1842-operator': 'inactive',
      '1844-arthur': 'alley', '1844-carton': 'threshold', '1844-operator': 'inactive',
      '1846-arthur': 'inside', '1846-carton': 'inside', '1846-operator': 'inactive',
    };
    const initial = send<EngineState>(state, { op: 'commit', id: 'arthur', mode: 'reconstruct', cards: [], choice: 'statement', placements: board });
    const project = (s: EngineState): Notebook => ({
      ...makeNotebook(s),
      board: s.statements?.arthur?.at(-1)?.board ?? {},
      transcript: {
        arthur: (s.statements?.arthur ?? []).map(turn => ({
          witness: 'arthur', pass: turn.pass, option: turn.option, shown: turn.shown ?? [], board: turn.board ?? {},
        })),
        june: [], sato: [],
      },
    });
    const before = project(initial);
    const attempt = startChallenge(before, '1844-operator');
    expect(finishChallenge(attempt, before)?.kind).toBe('not-recorded');
    const withRevision = send<EngineState>(initial, {
      op: 'commit', id: 'arthur', mode: 'confront', slot: '1844-operator', cards: ['panel', 'alley'],
      choice: 'ask-apprentice', placements: { '1844-operator': 'another person' },
    });
    expect(withRevision.error).toBeUndefined();
    const revised = project(withRevision);
    expect(finishChallenge(attempt, revised)).toMatchObject({
      kind: 'revised', before: 'inactive', after: 'another person', otherChanges: [],
    });
    expect(nextSupportedChallenge(revised, '1844-operator', ['panel', 'alley'])).toBe('1844-carton');
    expect(nextSupportedChallenge(revised, '1844-operator', ['panel'])).toBeUndefined();
    expect(finishChallenge(attempt, { ...revised, pass: 2 })).toBeNull();

    const withWithdrawal = send<EngineState>(initial, {
      op: 'commit', id: 'arthur', mode: 'confront', slot: '1844-operator', cards: ['panel', 'alley'],
      choice: 'ask-apprentice', placements: { '1844-operator': 'unknown' },
    });
    expect(withWithdrawal.error).toBeUndefined();
    expect(finishChallenge(attempt, project(withWithdrawal))).toMatchObject({
      kind: 'withdrawn', before: 'inactive', after: 'unknown',
    });
  });
});
