import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import { resolveLeadStatus } from '@/lib/lead-gates';
import type { EngineInterviewContext, EngineListItem, EngineState, Notebook, Report } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const question = 'Who keeps the official custody papers for this opening?';
const ask = { mode: 'ask', id: 'sato', stance: 'cite-policy', cards: ['program'], question };

async function fixture() {
  const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const run = await openBloodWasm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
    run<T>({ case_file: caseFile, state, command }, 'investigation\n');
  const start = send<EngineState>(undefined, { op: 'start' });
  const leads = (state: EngineState) => send<EngineListItem[]>(state, { op: 'leads' }).map(lead => lead.id);
  const preview = (state: EngineState) => send<Report>(state, { op: 'preview' });
  const search = (state: EngineState, id: string) => send<EngineState>(state, { op: 'search', id });
  const commit = (state: EngineState, command: Record<string, unknown>) => send<EngineState>(state, { op: 'commit', ...command });
  const context = (state: EngineState, command: Record<string, unknown>) => send<EngineInterviewContext>(state, { op: 'context', ...command });
  const options = (state: EngineState, command = ask) => context(state, command).options.map(option => option.id);
  return { start, leads, preview, search, commit, context, options, send };
}

function notebook(state: EngineState): Notebook {
  return { ...sampleNotebook(), tips: state.tips ?? [], cards: caseFile.cards.filter(card => state.evidence?.includes(card.id)).map(card => ({ ...card, facts: [] })) };
}

describe('early custody referral', () => {
  it('creates a real new witness-directed lead before the ordinary paperwork, with no proof shortcuts', async () => {
    const { start, leads, preview, search, commit, options } = await fixture();
    expect(start.evidence).toContain('program');
    expect(leads(start)).not.toContain('clerk');
    expect(search(start, 'clerk').error).toBeDefined();
    expect(options(start)).toContain('custody-referral');
    expect(options(start)).toContain('statement');
    expect(options(start)).toContain('hold-program');
    expect(options(start)).not.toContain('sign-custody');
    expect(options(start)).not.toContain('delay-only');
    expect(options(start)).not.toContain('dispute-custody');
    const neutral = commit(start, { ...ask, choice: 'statement', answer: 'The clerk handles the program.' });
    expect(neutral.error).toBeUndefined();
    expect(leads(neutral)).not.toContain('clerk');
    expect(options(neutral)).toContain('custody-referral');
    const referral = commit(start, { ...ask, choice: 'custody-referral', answer: 'This raw prose is not the official line.' });
    expect(referral.error).toBeUndefined();
    expect(referral.evidence).toEqual(start.evidence);
    expect(referral.tips).toEqual(['ask-clerk']);
    expect(referral.signed ?? []).toEqual([]);
    const recorded = referral.statements?.sato?.at(-1);
    expect(recorded?.line).toBe('The clerk has the official custody copy. Ask to see the ceremony packet.');
    expect(recorded?.answer).toBe(recorded?.line);
    expect(recorded?.line).not.toMatch(/07:42|08:16|crate|funding|signed|Arthur/i);
    expect(leads(referral)).toContain('clerk');
    expect(resolveLeadStatus('clerk', notebook(referral)).gate).toBeNull();
    expect(preview(referral).available).toEqual([]);
    expect(options(referral)).not.toContain('custody-referral');
    const handoff = search(referral, 'clerk');
    expect(handoff.error).toBeUndefined();
    expect(handoff.evidence).toContain('handoff');
    expect(handoff.evidence).not.toContain('bulletin');
    expect(handoff.evidence).not.toContain('transfer');
    expect(preview(handoff).available).toEqual([]);
    expect(leads(handoff)).toContain('crate-11');
    const sealed = search(handoff, 'crate-11');
    expect(sealed.evidence).toContain('seal');
    expect(preview(sealed).available).toEqual([]);
    const recovered = search(sealed, 'maintenance');
    expect(preview(recovered).available).toEqual(['recovery']);
    const custody = search(recovered, 'press');
    expect(preview(custody).available).toEqual(['recovery', 'custody']);
  });

  it('requires a currently shown program and valid witness/mode, while preserving alternative choices', async () => {
    const { start, context, options, commit, search, send } = await fixture();
    for (const cards of [[], ['accession'], ['shelf']]) {
      expect(options(start, { ...ask, cards })).not.toContain('custody-referral');
      expect(commit(start, { ...ask, cards, choice: 'custody-referral' }).error).toMatch(/unavailable/);
    }
    const earlier = commit(start, { ...ask, choice: 'statement', answer: 'The program is approved.' });
    expect(options(earlier, { ...ask, cards: [] })).not.toContain('custody-referral');
    expect(commit(earlier, { ...ask, cards: [], choice: 'custody-referral' }).error).toMatch(/unavailable/);
    expect(options(start, { ...ask, id: 'arthur' })).not.toContain('custody-referral');
    expect(commit(start, { ...ask, id: 'arthur', choice: 'custody-referral' }).error).toMatch(/unavailable/);
    const records = ['press', 'clerk'].reduce(search, start);
    expect(context(records, { ...ask, mode: 'reply', cards: ['handoff', 'bulletin'] }).options.map(option => option.id)).not.toContain('custody-referral');
    expect(commit(records, { ...ask, mode: 'reply', cards: ['handoff', 'bulletin'], choice: 'custody-referral' }).error).toMatch(/unavailable/);
    expect(send<EngineState>(start, { ...ask, op: 'context', mode: 'reconstruct' }).error).toMatch(/Only Arthur/);
    expect(send<EngineState>(start, { ...ask, op: 'context', mode: 'confront', slot: '1844-arthur' }).error).toBeDefined();
    expect(options(start, { ...ask, mode: 'question' })).toContain('custody-referral');
    expect(commit(start, { ...ask, mode: 'question', choice: 'hold-program' }).error).toBeUndefined();
  });

  it('retires the referral after actual presentation in this pass, not merely collection', async () => {
    const { start, options, commit, search, send } = await fixture();
    const known = ['press', 'clerk'].reduce(search, start);
    expect(options(known)).toContain('custody-referral');
    expect(options(known, { ...ask, cards: ['program', 'handoff'] })).not.toContain('custody-referral');
    expect(commit(known, { ...ask, cards: ['program', 'handoff'], choice: 'custody-referral' }).error).toMatch(/unavailable/);
    const shown = commit(known, { ...ask, cards: ['handoff'], choice: 'statement', answer: 'The clerk holds that copy.' });
    expect(shown.error).toBeUndefined();
    expect(options(shown)).not.toContain('custody-referral');
    expect(commit(shown, { ...ask, choice: 'custody-referral' }).error).toMatch(/unavailable/);
    expect(options(shown, { ...ask, cards: ['handoff','bulletin'], question: 'What explains these records?' })).toContain('sign-custody');
    const rewound = send<EngineState>(shown, { op: 'rewind', id: 'sato' });
    expect(rewound.error).toBeUndefined();
    expect(options(rewound)).toContain('custody-referral');
  });
});
