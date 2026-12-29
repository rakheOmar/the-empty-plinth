import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { caseFile, createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import { prepareTestimony, witnessCommit } from '@/lib/testimony-policy';
import { runInterviewTurn } from '@/lib/minico-client';
import type { InterviewCommand } from '@/types/game';

async function setup() {
  const bytes = readFileSync(new URL('../../engine/build/engine.wasm', import.meta.url));
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return createBloodEngine();
}

const cmd = (question: string, show: string[] = []): InterviewCommand => ({
  mode: 'ask', id: 'arthur', stance: 'press', slot: '', question, show,
});
const context = (engine: BloodEngine, command: InterviewCommand) => engine.buildContext({
  mode: command.mode, id: command.id, cards: command.show, stance: command.stance, slot: command.slot, question: command.question,
});
const lineFor = (id: string) => caseFile.witnesses.find(({ id }) => id === 'arthur')!.responses.find(t => t.id === id)!.line;
const promptOptions = (engine: BloodEngine, command: InterviewCommand) => (prepareTestimony(context(engine, command)).schema.properties as {
  option: { enum: string[] };
}).option.enum;
const statement = (answer: string) => ({ option: 'statement', placements: {}, answer });

afterEach(() => vi.unstubAllGlobals());

describe('Arthur narrative integrity with actual Blood contexts', () => {
  it('maintains the signed account on the real no-attachment first shift question, even for a contradictory model answer', async () => {
    const e = await setup();
    const ask = cmd('Tell me about your shift');
    const ctx = context(e, ask);
    expect(ctx.evidence).toEqual([]);
    expect(promptOptions(e, ask)).toEqual(['statement', 'hold-line']);
    expect(prepareTestimony(ctx).prompt).toContain('You signed that you stayed at the desk for 18:00–20:00.');
    expect(lineFor('hold-line')).toBe("I stayed at the desk from six until eight. That's what I signed.");
    const result = { option: 'hold-line', placements: {}, answer: 'I need to admit I left the desk.' };
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ content: JSON.stringify(result) })));
    const committed = await runInterviewTurn(e, ask, 'http://127.0.0.1:8080');
    const after = e.getState();
    expect(committed.answer).toBe(lineFor('hold-line'));
    expect(after.statements?.arthur).toHaveLength(1);
    expect(after.statements?.arthur?.[0]).toMatchObject({
      option: 'hold-line', question: ask.question, line: lineFor('hold-line'), answer: lineFor('hold-line'),
    });
    expect(after.tips ?? []).toEqual([]);
    expect(after.signed ?? []).toEqual([]);
    expect(e.getNotebook('arthur', null).findings.find(f => f.id === 'door')?.available).toBe(false);
  });

  it('gives the actual previous shift answer on followup but rejects signature denial or premature direct departure before mutating', async () => {
    const e = await setup();
    const first = cmd('Tell me about your shift');
    e.commit(witnessCommit(first, context(e, first), {
      option: 'hold-line', placements: {}, answer: 'I worked the evening shift.',
    }));
    const follow = cmd('What happened?');
    const ctx = context(e, follow);
    expect(ctx.recent_turns?.at(-1)).toEqual({ question: first.question, answer: lineFor('hold-line') });
    const req = prepareTestimony(ctx);
    expect(req.prompt).toContain(first.question);
    expect(req.prompt).toContain(lineFor('hold-line'));
    expect(req.prompt).toContain('Do not deny signing, concede a departure, or identify another person.');
    expect(req.prompt).not.toMatch(/June Bell|I was outside while the buzzer was silenced/);
    const prior = e.getState();
    for (const answer of ['I didn’t sign that I stayed at the desk.', 'I left the desk at 18:44.', "I shouldn't have signed that I stayed at the desk."]) {
      expect(() => e.commit(witnessCommit(follow, ctx, statement(answer)))).toThrow(/signed record|departure before any relevant exhibit/i);
      expect(e.getState()).toBe(prior);
    }
    const followWhy = cmd('Why?');
    expect(prepareTestimony(context(e, followWhy)).prompt).toContain('Maintain that account before any exit evidence');
    expect(() => witnessCommit(followWhy, context(e, followWhy), statement('I was outside at 18:44.'))).toThrow(/departure before any relevant exhibit/i);
    for (const answer of ["I don't know exactly what you mean.", 'I never left the desk.', 'I left the desk at 20:00 when my shift ended.']) {
      expect(witnessCommit(follow, ctx, statement(answer)).answer).toBe(answer);
    }
  });

  it('canonically records the authorized carton lead despite contradictory generated speech, with no false signed admission', async () => {
    const e = await setup();
    e.search('security');
    const ask = cmd('Who brought the carton to the west door?', ['door']);
    expect(promptOptions(e, ask)).toEqual(['statement', 'trace-carton']);
    const contradictory = "I don’t know what’s behind the coat rack.";
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({
      content: JSON.stringify({ option: 'trace-carton', placements: {}, answer: contradictory }),
    })));
    const result = await runInterviewTurn(e, ask, 'http://127.0.0.1:8080');
    const state = e.getState();
    expect(result.answer).toBe(lineFor('trace-carton'));
    expect(state.statements?.arthur?.at(-1)).toMatchObject({ line: lineFor('trace-carton'), answer: lineFor('trace-carton') });
    expect(state.tips).toContain('ask-tom');
    expect(state.signed ?? []).not.toContain('arthur');
    const next = context(e, cmd('What do you mean?'));
    expect(next.recent_turns?.at(-1)?.answer).toBe(lineFor('trace-carton'));
    expect(prepareTestimony(next).prompt).not.toContain(contradictory);
  });

  it('does not misquote the shown badge log, while allowing correct directions and disputes about the bearer', async () => {
    const e = await setup();
    e.search('security');
    const ask = cmd('Can you account for badge entries 18:42 and 18:46?', ['door']);
    const ctx = context(e, ask);
    expect(ctx.options.map(({ id }) => id)).toContain('trace-carton');
    expect(promptOptions(e, ask)).toEqual(['statement']);
    expect(() => witnessCommit(ask, ctx, { option: 'trace-carton', placements: {}, answer: '' })).toThrow(/unrelated to the question/i);
    expect(promptOptions(e, cmd('How do the west door entries fit your signed duty sheet?', ['door']))).not.toContain('trace-carton');
    expect(promptOptions(e, cmd('Who brought the carton to the west door?', ['door']))).toContain('trace-carton');
    expect(promptOptions(e, cmd('What happened?', ['door']))).toContain('trace-carton');
    expect(promptOptions(e, cmd('What happened during your shift?', ['door']))).toContain('trace-carton');
    expect(prepareTestimony(ctx).prompt).toContain('Badge #04 was logged OUT at 18:42 and IN at 18:46.');
    expect(prepareTestimony(ctx).prompt).toContain('badge log alone does not identify its bearer');
    const before = e.getState();
    for (const incorrect of [
      'Badge #04 left at 18:42 and 18:46.',
      'The badge went out at 18:46.',
      'The log shows in at 18:42.',
      '18:42 in, 18:46 out.',
    ]) {
      expect(() => e.commit(witnessCommit(ask, ctx, statement(incorrect)))).toThrow(/misquoted the shown badge log/i);
      expect(e.getState()).toBe(before);
    }
    for (const valid of [
      'Badge #04 went out at 18:42 and came back in at 18:46.',
      "I can't say who carried the badge.",
      'It was not out at 18:46.',
    ]) expect(witnessCommit(ask, ctx, statement(valid)).answer).toBe(valid);
  });

  it('keeps the signed admission separately gated and permits evidence-backed open discussion', async () => {
    const e = await setup();
    const ask = () => cmd('Were you away from the desk during the shift?');
    expect(context(e, ask()).options.map(({ id }) => id)).not.toContain('admit-bypass');
    for (const id of ['security', 'panel', 'alley']) e.search(id);
    const withDoor = cmd('Were you outside at 18:44?', ['door']);
    expect(context(e, withDoor).options.map(({ id }) => id)).not.toContain('admit-bypass');
    expect(witnessCommit(withDoor, context(e, withDoor), statement('I was outside at 18:44.')).answer).toBe('I was outside at 18:44.');
    expect(() => witnessCommit(withDoor, context(e, withDoor), statement('I never signed the duty sheet.'))).toThrow(/signed record/i);
    const oneFeed = cmd('What did the panel establish?', ['panel']);
    expect(context(e, oneFeed).options.map(({ id }) => id)).not.toContain('admit-bypass');
    const both = cmd('What did the override and alley evidence establish?', ['panel', 'alley']);
    const bothCtx = context(e, both);
    expect(bothCtx.options.map(({ id }) => id)).toContain('admit-bypass');
    e.commit(witnessCommit(both, bothCtx, { option: 'admit-bypass', placements: {}, answer: 'I did not leave the desk.' }));
    expect(e.getState().signed).toContain('arthur');
    expect(e.getState().tips).toContain('arthur-admission');
    expect(e.getState().statements?.arthur?.at(-1)).toMatchObject({
      option: 'admit-bypass', answer: lineFor('admit-bypass'), line: lineFor('admit-bypass'),
    });
  });
});
