import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BloodValidationError, caseFile, createBloodEngine, openBloodWasm } from '@/lib/blood-engine';
import type { BloodEngine } from '@/lib/blood-engine';
import { isShareableExhibit } from '@/lib/evidence-access';
import type { BoardPlacements, EngineListItem, Report, WitnessId } from '@/types/game';

const wasmBuffer = () => {
  const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
};

const firstBoard: BoardPlacements = {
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

async function setup() {
  const bytes = wasmBuffer();
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return {
    engine: await createBloodEngine(),
    full: await openBloodWasm(bytes),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('Blood notebook read projection', () => {
  it('only displays the synchronized operator fact after collecting both records', async () => {
    const { engine } = await setup();
    engine.search('security');
    engine.search('alley');
    const before = engine.getNotebook('arthur', null).cards.find(card => card.id === 'alley');
    expect(before?.facts).toContain('1844-arthur: alley');
    expect(before?.facts).not.toContain('1844-operator: another person');
    engine.search('panel');
    const after = engine.getNotebook('arthur', null).cards.find(card => card.id === 'alley');
    expect(after?.facts).toContain('1844-operator: another person');
  });
  it('assigns exhibit numbers by acquisition, not authored card order, so unrelated searches cannot renumber them', async () => {
    const { engine } = await setup();
    const known = () => {
      const before = structuredClone(engine.getState());
      const ids = engine.getNotebook('arthur', null).cards.map(card => card.id);
      expect(engine.getState()).toEqual(before);
      expect(ids).toEqual(before.evidence);
      return ids;
    };
    expect(known()).toEqual(['accession', 'program', 'shelf']);
    for (const lead of ['maintenance', 'annex', 'crate-11']) engine.search(lead);
    const first = known();
    expect(first).toEqual(['accession', 'program', 'shelf', 'transfer', 'crates', 'seal']);
    for (const lead of ['security', 'panel', 'alley']) {
      const previous = known();
      engine.search(lead);
      expect(known().slice(0, previous.length)).toEqual(previous);
    }
    expect(known()).toEqual([...first, 'overnight', 'door', 'duty', 'panel', 'alley']);
    expect(known().indexOf('crates') + 1).toBe(5);
    expect(known()).not.toContain('urn');
    const other = await setup();
    for (const lead of ['security', 'panel', 'alley', 'maintenance', 'annex', 'crate-11']) other.engine.search(lead);
    const reordered = other.engine.getNotebook('arthur', null).cards.map(card => card.id);
    expect(reordered).toEqual(['accession', 'program', 'shelf', 'overnight', 'door', 'duty', 'panel', 'alley', 'transfer', 'crates', 'seal']);
    expect(reordered.indexOf('crates') + 1).toBe(10);
    expect(new Set(reordered)).toEqual(new Set(known()));
  });
  for (const protect of [true, false]) {
    it(`matches the full Blood queries throughout a ${protect ? 'protected' : 'public'} case`, async () => {
      const { engine, full } = await setup();
      function check(witness: WitnessId = 'arthur') {
        const state = engine.getState();
        const before = structuredClone(state);
        const query = <T>(op: string): T => full<T>({ case_file: caseFile, state, command: { op } }, 'investigation\n');
        const notebook = engine.getNotebook(witness, null);
        expect(notebook.leads).toEqual((query<EngineListItem[]>('leads') ?? []).map(({ id, label }) => ({ id, title: label })));
        const entitled = new Map((query<EngineListItem[]>('cards') ?? []).map(item => [item.id, item]));
        expect(notebook.cards.map(card => card.id)).toEqual(state.evidence);
        expect(notebook.cards).toEqual((state.evidence ?? []).map(id => entitled.get(id)!).map(({ id, label }) => {
          const card = caseFile.cards.find((item) => item.id === id);
          return { id, title: label, text: card?.text ?? '', facts: Object.entries(card?.facts ?? {})
            .filter(([key]) => (card?.factNeeds?.[key] ?? []).every(required => (state.evidence ?? []).includes(required)))
            .map(([k, v]) => `${k}: ${v}`) };
        }));
        const preview = query<Report>('preview');
        expect(notebook.report).toEqual(preview);
        expect(notebook.findings.filter(({ available }) => available).map(({ id }) => id)).toEqual(preview.available ?? []);
        expect(notebook.findings.find(({ id }) => id === 'public-june')?.blocked).toBe(Boolean(state.protected));
        for (const { id } of caseFile.witnesses) {
          expect(notebook.transcript[id]).toEqual((state.statements?.[id] ?? []).map((turn) => ({
            witness: id,
            pass: turn.pass,
            option: turn.option,
            question: turn.question,
            answer: turn.answer,
            line: turn.line,
            shown: turn.shown ?? [],
            board: turn.board ?? {},
          })));
        }
        expect(engine.getState()).toEqual(before);
        return notebook;
      }

      check();
      expect(() => engine.search('roster')).toThrow();
      expect(() => engine.inspect('seal')).toThrow();
      expect(() => engine.buildContext({ mode: 'ask', id: 'june', cards: [], stance: 'press', slot: '', question: 'Where were you?' })).toThrow();
      check();

      for (const lead of ['maintenance', 'annex', 'crate-11', 'security', 'panel', 'alley']) {
        engine.search(lead);
        check();
      }
      engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: firstBoard, cards: ['door'], stance: 'press' });
      check();
      engine.commit({
        op: 'commit', mode: 'confront', id: 'arthur', choice: 'ask-apprentice', cards: ['panel', 'alley'],
        slot: '1844-operator', placements: { '1844-operator': 'another person' },
      });
      check();
      engine.commit({
        op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', cards: [], question: 'Where exactly was the carton?',
        answer: 'It was on the tailgate.', placements: { '1844-carton': 'tailgate' },
      });
      check();
      const firstPassIds = check().cards.map(card => card.id);
      engine.rewind('arthur');
      expect(check().cards.map(card => card.id)).toEqual(firstPassIds);
      engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement',
        id: 'arthur', placements: { ...firstBoard, '1844-arthur': 'alley', '1844-operator': 'another person', '1844-carton': 'tailgate' },
        cards: ['alley'], stance: 'press',
      });
      expect(check().passes).toHaveLength(2);
      engine.search('roster');
      engine.commit({ op: 'commit', mode: 'question', id: 'june', choice: 'request-privacy', cards: ['panel', 'alley'] });
      expect(check('june').offered).toBe(true);
      if (protect) {
        const priorIds = check('june').cards.map(card => card.id);
        expect(priorIds).not.toContain('correction');
        engine.accept();
        const protectedNotebook = check('june');
        expect(protectedNotebook.cards.map(card => card.id)).toEqual([...priorIds, 'correction']);
        expect(isShareableExhibit(protectedNotebook, 'correction')).toBe(false);
        expect(protectedNotebook.report?.private_note).toMatch(/private shift record/);
        const state = engine.getState();
        expect(() => engine.file(['public-june'])).toThrow(/promise/);
        expect(() => engine.rewind('june')).toThrow(/prevents another pass/);
        expect(engine.getState()).toBe(state);
      } else {
        engine.decline();
        expect(check('june').protected).toBe(false);
        engine.search('runner');
        expect(check('june').findings.find(({ id }) => id === 'public-june')?.available).toBe(true);
      }
      engine.search('coat-rack');
      engine.search('press');
      engine.search('clerk');
      engine.commit({ op: 'commit', mode: 'reply', id: 'sato', choice: 'sign-custody', cards: ['handoff', 'bulletin'] });
      expect(check('sato').report?.headline?.join('\n')).toMatch(/Signed admission/);
      const report = engine.file(['custody']).report;
      expect(engine.getNotebook('sato', report).report).toEqual(report);
      expect(check().filed).toBe(true);
    });
  }
});

const longQuestion = (i: number) => 'Where was the carton? '.repeat(24).slice(0, 495) + String(i).padStart(4, '0');
const longAnswer = 'The carton was on the tailgate. I can only speak to what I saw near the entrance. '.repeat(2).slice(0, 140);
const ask = (engine: BloodEngine, i: number) => engine.commit({
  op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', cards: [], question: longQuestion(i), answer: longAnswer,
});

describe('Blood response capacity', () => {
  it('records exact legal long transcripts beyond 64 KiB and rejects invalid mutations without changing state', async () => {
    const { engine, full } = await setup();
    engine.search('security');
    engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: firstBoard, cards: ['door'], stance: 'press' });
    for (let i = 0; i < 110; i++) ask(engine, i);
    const state = engine.getState();
    expect(new TextEncoder().encode(JSON.stringify(state)).byteLength).toBeGreaterThan(65536);
    const notebook = engine.getNotebook('arthur', null);
    expect(notebook.transcript.arthur).toHaveLength(111);
    expect(notebook.transcript.arthur.slice(1).map(({ question, answer }) => ({ question, answer }))).toEqual(
      Array.from({ length: 110 }, (_, i) => ({ question: longQuestion(i), answer: longAnswer })),
    );
    expect(notebook.report).toEqual(full({ case_file: caseFile, state, command: { op: 'preview' } }, 'investigation\n'));
    expect(engine.buildContext({ mode: 'ask', id: 'arthur', cards: [], stance: 'press', slot: '', question: 'What next?' }).recent_dialogue).toEqual(
      [107, 108, 109].map((i) => `Q: ${longQuestion(i)}\nA: ${longAnswer}`),
    );
    expect(() => engine.commit({ op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', question: 'x'.repeat(501), answer: 'a' })).toThrow(/500 bytes/);
    expect(engine.getState()).toBe(state);
  }, 30000);

  it('reports the required byte count on insufficient capacity, while zero still denotes a malformed request', async () => {
    const { instance } = await WebAssembly.instantiate(wasmBuffer());
    const wasm = instance.exports as unknown as {
      memory: WebAssembly.Memory;
      blood_alloc: (size: number, align: number) => number;
      blood_free: (ptr: number, size: number) => void;
      dispatch_json: (input: number, inputLen: number, output: number, cap: number) => number;
    };
    const input = new TextEncoder().encode('investigation\n' + JSON.stringify({ case_file: caseFile, command: { op: 'start' } }));
    const inputPtr = wasm.blood_alloc(input.length, 1) >>> 0;
    const tinyPtr = wasm.blood_alloc(1, 1) >>> 0;
    let view = new Uint8Array(wasm.memory.buffer);
    view.set(input, inputPtr);
    view[tinyPtr] = 0x5a;
    const required = wasm.dispatch_json(inputPtr, input.length, tinyPtr, 1);
    expect(required).toBeGreaterThan(1);
    expect(new Uint8Array(wasm.memory.buffer)[tinyPtr]).toBe(0x5a);
    const outputPtr = wasm.blood_alloc(required, 1) >>> 0;
    expect(wasm.dispatch_json(inputPtr, input.length, outputPtr, required)).toBe(required);
    expect(JSON.parse(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, outputPtr, required))).evidence).toEqual(caseFile.initial);
    view = new Uint8Array(wasm.memory.buffer);
    view[inputPtr] = 0xff;
    expect(wasm.dispatch_json(inputPtr, 1, outputPtr, required)).toBe(0);
    wasm.blood_free(outputPtr, required);
    wasm.blood_free(tinyPtr, 1);
    wasm.blood_free(inputPtr, input.length);
  });

  it('keeps the previous state if a legal-sized next turn would exceed the output ceiling', async () => {
    const { engine } = await setup();
    const state = ask(engine, 0);
    const turns = state.statements?.arthur;
    expect(turns).toBeDefined();
    if (!turns) throw new Error('No Arthur testimony');
    const record = turns[0];
    const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
    const recordSize = size(record) + 1;
    const additional = Math.floor((1048576 - size(state)) / recordSize);
    for (let i = 0; i < additional; i++) turns.push(structuredClone(record));
    expect(size(state)).toBeLessThanOrEqual(1048576);
    expect(size(state) + recordSize).toBeGreaterThan(1048576);
    const before = structuredClone(state);
    expect(() => ask(engine, 1)).toThrow(/1 MiB limit/);
    expect(engine.getState()).toBe(state);
    expect(engine.getState()).toEqual(before);
  }, 30000);
});

describe('Blood authority across report and interview boundaries', () => {
  it('previews selected findings and never reuses a stale unfiled confidentiality draft', async () => {
    const { engine, full } = await setup();
    for (const lead of ['security', 'panel', 'alley', 'roster', 'runner', 'maintenance', 'annex', 'crate-11']) {
      engine.search(lead);
    }
    const original = structuredClone(engine.getState());
    const selected = engine.preview(['recovery']);
    expect(selected.headline?.join('\n')).toMatch(/TC-1976 recovered/);
    expect(selected.headline?.join('\n')).not.toMatch(/June Bell operated/);
    expect(selected.available).toContain('public-june');
    const staleDraft = engine.preview([]);
    expect(staleDraft.headline?.join('\n')).toMatch(/June Bell operated/);
    expect(engine.getState()).toEqual(original);

    engine.commit({ op: 'commit', mode: 'question', id: 'june', choice: 'request-privacy', cards: ['panel', 'alley'] });
    engine.accept();
    const protectedState = structuredClone(engine.getState());
    const safeDraft = engine.getNotebook('june', staleDraft).report;
    expect(safeDraft?.headline?.join('\n')).not.toMatch(/June Bell operated/);
    expect(safeDraft?.private_note).toMatch(/private shift record/);
    expect(() => engine.file(['public-june'])).toThrow(/promise/);
    expect(engine.getState()).toEqual(protectedState);

    const raw = full<Report & { state_delta: { filed: true } }>({
      case_file: caseFile, state: protectedState, command: { op: 'file', findings: ['recovery'] },
    }, 'investigation\n');
    expect(raw.state_delta).toEqual({ filed: true });
    const { nextState, report } = engine.file(['recovery']);
    expect(nextState.filed).toBe(true);
    expect(report.filed).toBe(true);
    expect(report).not.toHaveProperty('state_delta');
    const closed = engine.getState();
    const snapshot = structuredClone(closed);
    const blocked = [
      () => engine.search('press'),
      () => engine.buildContext({ mode: 'ask', id: 'arthur', cards: [], stance: 'press', slot: '', question: 'Hello' }),
      () => engine.commit({ op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', question: 'Hello', answer: 'Good morning.' }),
      () => engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: firstBoard, cards: [], stance: 'press' }),
      () => engine.rewind('arthur'),
      () => engine.accept(),
      () => engine.decline(),
      () => engine.file(['recovery']),
    ];
    for (const action of blocked) {
      let caught: unknown;
      try { action(); } catch (error) { caught = error; }
      expect(caught).toBeInstanceOf(BloodValidationError);
      expect(caught).toMatchObject({ code: 'case-closed' });
      expect(engine.getState()).toBe(closed);
      expect(engine.getState()).toEqual(snapshot);
    }
    expect(engine.getNotebook('june', report).report).toEqual(report);
    const review = engine.getNotebook('june', null);
    expect(review.filed).toBe(true);
    expect(review.protected).toBe(true);
    expect(review.report?.filed).toBe(false);
    expect(review.report?.headline?.join('\n')).not.toMatch(/June Bell operated/);
    expect(engine.inspect('seal')).toBeDefined();
    expect(() => engine.inspect('bulletin')).toThrow(/not in your notebook/);

    const fresh = await createBloodEngine();
    expect(fresh.getState().filed).toBe(false);
    expect(fresh.getState().protected).toBe(false);
    expect(fresh.getState().evidence).toEqual(caseFile.initial);
    expect(fresh.getNotebook('arthur', null).transcript.arthur).toHaveLength(0);
    expect(engine.getState()).toEqual(snapshot);
  });

  it('distinguishes invalid placements from a retryable panel conflict and preserves prior state', async () => {
    const { engine } = await setup();
    const before = structuredClone(engine.getState());
    const attempt = (placements: BoardPlacements) => {
      try {
        engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements, cards: [], stance: 'press' });
      } catch (error) {
        return error;
      }
      throw new Error('Expected Blood placement rejection');
    };
    const invalid = attempt({ ...firstBoard, '1842-arthur': 'vault' });
    expect(invalid).toBeInstanceOf(BloodValidationError);
    expect(invalid).toMatchObject({ code: 'invalid-placement' });
    expect(engine.getState()).toEqual(before);
    const conflicting = attempt({ ...firstBoard, '1844-arthur': 'alley' });
    expect(conflicting).toBeInstanceOf(BloodValidationError);
    expect(conflicting).toMatchObject({ code: 'panel-conflict' });
    expect(engine.getState()).toEqual(before);
    engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: firstBoard, cards: [], stance: 'press' });
    expect(engine.getNotebook('arthur', null).board).toEqual(firstBoard);
  });

  it('does not offer or commit a motive dispute in the custody-specific right of reply', async () => {
    const { engine } = await setup();
    for (const lead of ['maintenance', 'press', 'clerk', 'archive', 'donor']) engine.search(lead);
    const cards = ['handoff', 'bulletin'];
    engine.commit({ op: 'commit', mode: 'question', id: 'sato', choice: 'dispute-motive', cards: ['reyes-draft', 'donor-letter'] });
    const context = engine.buildContext({ mode: 'reply', id: 'sato', cards, stance: 'press', slot: '', question: '' });
    expect(context.options.map(({ id }) => id)).not.toContain('dispute-motive');
    expect(context.options.map(({ id }) => id)).not.toContain('hold-program');
    expect(context.options.map(({ id }) => id)).toContain('sign-custody');
    expect(context.evidence.map(({ id }) => id).sort()).toEqual(cards.slice().sort());
    expect(context.existing.join(' ')).not.toMatch(/funding threat/);
    for (const invalid of [[], ['handoff'], [...cards, 'donor-letter'], ['handoff', 'handoff']]) {
      expect(() => engine.buildContext({ mode: 'reply', id: 'sato', cards: invalid, stance: 'press', slot: '', question: '' })).toThrow(/Right of reply unavailable/);
      expect(() => engine.commit({ op: 'commit', mode: 'reply', id: 'sato', choice: 'sign-custody', cards: invalid })).toThrow(/Right of reply unavailable/);
    }
    const before = structuredClone(engine.getState());
    expect(() => engine.commit({ op: 'commit', mode: 'reply', id: 'sato', choice: 'dispute-motive', cards })).toThrow(/unavailable/);
    expect(engine.getState()).toEqual(before);
    engine.commit({ op: 'commit', mode: 'reply', id: 'sato', choice: 'sign-custody', cards });
    expect(engine.getState().tips).toContain('sato-admission');
    expect(engine.preview(['recovery']).headline?.join('\n') ?? '').not.toMatch(/Signed admission/);
    expect(engine.preview(['custody']).headline?.join('\n')).toMatch(/Signed admission/);
  });

  it('keeps exhibit summaries and recent spoken turns scoped to the current pass', async () => {
    const { engine } = await setup();
    for (const lead of ['security', 'panel', 'alley']) engine.search(lead);
    engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: firstBoard, cards: ['door'], stance: 'press' });
    for (let i = 0; i < 4; i++) {
      engine.commit({
        op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', cards: i === 0 ? ['panel', 'alley'] : [],
        question: `Question ${i}`, answer: `Answer ${i}`,
      });
    }
    engine.commit({ op: 'commit', mode: 'question', id: 'arthur', choice: 'hold-line', cards: [] });
    const askContext = () => engine.buildContext({
      mode: 'ask', id: 'arthur', cards: [], stance: 'press', slot: '', question: 'What next?',
    });
    const context = askContext();
    expect(context.evidence.map(({ id }) => id)).toEqual(['door', 'panel', 'alley']);
    expect(context.slots['1844-operator']).toEqual(['another person', 'unknown']);
    expect(context.recent_turns).toEqual([1, 2, 3].map(i => ({ question: `Question ${i}`, answer: `Answer ${i}` })));
    expect(context.existing).toHaveLength(1);
    expect(() => engine.buildContext({
      mode: 'confront', id: 'arthur', cards: ['alley'], stance: 'press', slot: '1844-operator', question: '',
    })).toThrow(/doesn't contradict/);
    expect(engine.buildContext({
      mode: 'confront', id: 'arthur', cards: ['panel', 'alley'], stance: 'press', slot: '1844-operator', question: '',
    }).challenge).toMatch(/another person/);
    engine.rewind('arthur');
    const next = askContext();
    expect(next.evidence).toEqual([]);
    expect(next.recent_turns).toEqual([]);
    expect(next.existing).toEqual([]);
    expect(next.board).toEqual({});
  });

  it('rejects unsupported confrontation collateral without changing the real notebook, but allows exact currently shown evidence', async () => {
    const { engine } = await setup();
    for (const lead of ['security', 'panel', 'alley']) engine.search(lead);
    const board = { ...firstBoard, '1844-arthur': 'alley', '1844-operator': 'inactive' };
    engine.commit({ op: 'commit', mode: 'reconstruct', choice: 'statement', id: 'arthur', placements: board, cards: [], stance: 'press' });
    const command = { op: 'commit', mode: 'confront', id: 'arthur', choice: 'ask-apprentice', cards: ['panel', 'alley'], slot: '1844-operator' };
    const context = engine.buildContext({ id: 'arthur', mode: 'confront', cards: ['panel', 'alley'], stance: 'press', slot: '1844-operator', question: '' });
    expect(context.slots).toEqual({ '1844-operator': ['another person', 'unknown'], '1844-carton': ['tailgate'] });
    const before = engine.getState();
    const snapshot = structuredClone(before);
    let caught: unknown;
    try { engine.commit({ ...command, placements: { '1844-operator': 'another person', '1846-operator': 'Arthur' } }); } catch (error) { caught = error; }
    expect(caught).toBeInstanceOf(BloodValidationError);
    expect(caught).toMatchObject({ code: 'invalid-confront-change' });
    expect(engine.getState()).toBe(before);
    expect(engine.getState()).toEqual(snapshot);
    engine.commit({ ...command, placements: { '1844-operator': 'another person', '1844-carton': 'tailgate' } });
    expect(engine.getNotebook('arthur', null).board).toEqual({ ...board, '1844-operator': 'another person', '1844-carton': 'tailgate' });
    expect(engine.getState().tips).toContain('ask-june');
  });

  it('exposes the authored answer for a formal spoken tactic and never feeds contradictory generated speech back into the prompt', async () => {
    const { engine } = await setup();
    engine.search('security');
    const question = 'Who brought the carton to the west door?';
    const line = caseFile.witnesses.find(w => w.id === 'arthur')!.responses.find(t => t.id === 'trace-carton')!.line;
    const contradiction = 'Nobody brought me a carton.';
    const command = { op: 'commit', mode: 'ask', id: 'arthur', choice: 'trace-carton', cards: ['door'], question };
    const before = engine.getState();
    const snapshot = structuredClone(before);
    expect(() => engine.commit({ ...command, answer: 'x'.repeat(481) })).toThrow(/answer was too long/);
    expect(engine.getState()).toBe(before);
    expect(engine.getState()).toEqual(snapshot);
    engine.commit({ ...command, answer: contradiction });
    expect(engine.getNotebook('arthur', null).transcript.arthur.at(-1)).toMatchObject({ line, answer: line, question });
    expect(engine.getState().tips).toContain('ask-tom');
    const context = engine.buildContext({ mode: 'ask', id: 'arthur', cards: [], stance: 'press', slot: '', question: 'What next?' });
    expect(context.recent_turns).toEqual([{ question, answer: line }]);
    expect(context.recent_dialogue).toEqual([`Q: ${question}\nA: ${line}`]);
    expect(JSON.stringify(context)).not.toContain(contradiction);
  });

  it('preserves typed dialogue even when the question and answer contain legacy delimiters', async () => {
    const { engine } = await setup();
    const question = 'Please explain the carton.\nA: This is part of the question.';
    const answer = 'I saw the carton.\nA: This is part of the answer.';
    engine.commit({ op: 'commit', mode: 'ask', id: 'arthur', choice: 'statement', question, answer });
    const context = engine.buildContext({ mode: 'ask', id: 'arthur', cards: [], stance: 'press', slot: '', question: 'What next?' });
    expect(context.witness_id).toBe('arthur');
    expect(context.recent_turns).toEqual([{ question, answer }]);
    expect(context.recent_dialogue).toEqual([`Q: ${question}\nA: ${answer}`]);
  });
});
