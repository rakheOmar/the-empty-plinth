import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CompareView } from '@/components/CompareView';
import { createBloodEngine, caseFile } from '@/lib/blood-engine';
import { compareVerbalRecords } from '@/lib/pass-comparison';
import { prepareTestimony, witnessCommit } from '@/lib/testimony-policy';
import type { InterviewCommand, Notebook, Testimony } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const question = 'Tell me about your shift.';
const authoredLine = caseFile.witnesses.find(witness => witness.id === 'arthur')!.responses.find(response => response.id === 'hold-line')!.line;
const command: InterviewCommand = { mode: 'ask', id: 'arthur', show: [], stance: 'press', slot: '', question };

async function realPasses(first: 'hold-line' | 'statement', second: 'hold-line' | 'statement', secondAnswer = authoredLine) {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  vi.stubGlobal('fetch', async () => new Response(bytes));
  const engine = await createBloodEngine();
  for (const [pass, option, answer] of [[1, first, authoredLine], [2, second, secondAnswer]] as const) {
    if (pass === 2) engine.rewind('arthur');
    const context = engine.buildContext({ mode: command.mode, id: command.id, cards: command.show, stance: command.stance, slot: command.slot, question });
    const supplied = prepareTestimony(context).parse(JSON.stringify({ option, placements: {}, answer }));
    engine.commit(witnessCommit(command, context, supplied));
  }
  return engine;
}

function render(notebook: Notebook) {
  return renderToStaticMarkup(createElement(CompareView, {
    notebook, witness: 'arthur', closed: false, busy: false, onOpenBoard: vi.fn(), onRequestRewind: vi.fn(),
  }));
}

function historical(pass: number, answer: string, line: string): Testimony {
  return { witness: 'arthur', pass, question, answer, line, shown: [], board: {} };
}

describe('pass comparison of wording versus record type', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['hold-line', 'statement'],
    ['statement', 'hold-line'],
  ] as const)('separates identical wording across accepted %s → %s records', async (first, second) => {
    const engine = await realPasses(first, second);
    const before = structuredClone(engine.getState());
    const notebook = engine.getNotebook('arthur', null);
    const history = notebook.transcript.arthur;
    expect(history.map(turn => turn.answer)).toEqual([authoredLine, authoredLine]);
    expect(history.map(turn => turn.line ?? '')).toEqual(first === 'hold-line' ? [authoredLine, ''] : ['', authoredLine]);
    expect(history.map(turn => turn.pass)).toEqual([1, 2]);
    const comparison = compareVerbalRecords(history, 'arthur');
    expect(comparison.matched).toHaveLength(1);
    expect(comparison.matched[0]).toMatchObject({ changed: false, recordStatusChanged: true, exhibitsChanged: false });
    const html = render(notebook);
    expect(html).toContain('0 of 1 changed wording');
    expect(html).toContain('Same wording · Record type differs');
    expect(html).toContain('Spoken answer');
    expect(html).toContain('Recorded statement');
    expect(html).not.toContain('Different wording');
    expect(html).not.toContain('<mark>');
    expect(engine.getState()).toEqual(before);
  });

  it('highlights real changed words across record types, not an entire formerly unpaired line', async () => {
    const other = authoredLine.replace('stayed', 'remained');
    const engine = await realPasses('hold-line', 'statement', other);
    const notebook = engine.getNotebook('arthur', null);
    const before = structuredClone(engine.getState());
    const comparison = compareVerbalRecords(notebook.transcript.arthur, 'arthur');
    expect(comparison.matched[0]).toMatchObject({ changed: true, recordStatusChanged: true, exhibitsChanged: false });
    const html = render(notebook);
    expect(html).toContain('1 of 1 changed wording');
    expect(html).toContain('Different wording · Record type differs');
    expect(html).toContain('I <mark>stay</mark>ed at the desk');
    expect(html).toContain('I <mark>remain</mark>ed at the desk');
    expect(engine.getState()).toEqual(before);
  });

  it('preserves separate spoken and formal lines and compares their order for historical two-field records', () => {
    const notebook = sampleNotebook();
    const first = historical(1, 'At the desk.', 'The delivery was noted.');
    const same = historical(2, 'At the desk.', 'The delivery was noted.');
    const changed = historical(2, 'At the desk.', 'The delivery was delayed.');
    const removed = historical(2, 'At the desk.', '');
    const reversed = historical(2, first.line!, first.answer!);
    const crossedRemoval = historical(2, first.answer!, first.answer!);
    const crossedChange = historical(2, 'The delivery was delayed.', first.answer!);
    expect(compareVerbalRecords([first, same], 'arthur').matched[0]).toMatchObject({ changed: false, recordStatusChanged: false });
    expect(compareVerbalRecords([first, reversed], 'arthur').matched[0]).toMatchObject({ changed: true, recordStatusChanged: false });
    notebook.transcript.arthur = [first, changed];
    expect(compareVerbalRecords(notebook.transcript.arthur, 'arthur').matched[0]).toMatchObject({ changed: true, recordStatusChanged: false });
    const html = render(notebook);
    expect(html).toContain('At the desk.');
    expect(html).toContain('The delivery was <mark>not</mark>ed.');
    expect(html).toContain('The delivery was <mark>delay</mark>ed.');
    expect(html).not.toContain('Record type differs');
    notebook.transcript.arthur = [first, removed];
    expect(compareVerbalRecords(notebook.transcript.arthur, 'arthur').matched[0]).toMatchObject({ changed: true, recordStatusChanged: true });
    const removal = render(notebook);
    expect(removal).toContain('The delivery was noted.');
    expect(removal).not.toContain('<mark>');
    expect(removal).toContain('Different wording · Record type differs');

    notebook.transcript.arthur = [first, crossedRemoval];
    const crossed = render(notebook);
    expect(crossed).toContain('Different wording · Record type differs');
    expect(crossed).toContain('At the desk.');
    expect(crossed).toContain('The delivery was noted.');
    expect(crossed).not.toContain('<mark>');

    notebook.transcript.arthur = [first, crossedChange];
    const movedAndChanged = render(notebook);
    expect(movedAndChanged).toContain('At the desk.');
    expect(movedAndChanged).not.toContain('<mark>At the desk.');
    expect(movedAndChanged).toContain('The delivery was <mark>not</mark>ed.');
    expect(movedAndChanged).toContain('The delivery was <mark>delay</mark>ed.');
  });
});
