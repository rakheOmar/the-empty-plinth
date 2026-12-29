import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import { getInterviewSuggestions } from '@/lib/investigation-guidance';
import { resolveLeadStatus } from '@/lib/lead-gates';
import { prepareTestimony, witnessCommit } from '@/lib/testimony-policy';
import type { InterviewCommand } from '@/types/game';

const PUBLIC_QUESTION = 'Who keeps the official custody papers for this opening?';
const cmd = (question = PUBLIC_QUESTION, show = ['program']): InterviewCommand => ({ mode: 'ask', id: 'sato', stance: 'cite-policy', show, question, slot: '' });
const contextFor = (e: BloodEngine, c: InterviewCommand) => e.buildContext({ mode: c.mode, id: c.id, stance: c.stance, cards: c.show, question: c.question, slot: c.slot });
const optionEnum = (r: ReturnType<typeof prepareTestimony>) => (r.schema.properties as { option: { enum: string[] } }).option.enum;
const referral = { option: 'custody-referral', placements: {}, answer: 'Ask the clerk for those papers.' };

async function freshEngine(): Promise<BloodEngine> {
  const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  vi.stubGlobal('fetch', async () => new Response(buf));
  return createBloodEngine();
}

afterEach(() => vi.unstubAllGlobals());

describe('public program custody referral in actual candidate Blood context', () => {
  it('suggests a real available source, leaves a neutral alternative and opens the clerk only after a selected formal tactic', async () => {
    const engine = await freshEngine();
    let book = engine.getNotebook('sato', null);
    expect(book.leads.some(l => l.id === 'clerk')).toBe(false);
    expect(book.cards.map(c => c.id)).toEqual(['accession', 'program', 'shelf']);
    expect(getInterviewSuggestions(book, 'sato')[0]).toEqual({ question: PUBLIC_QUESTION, cards: ['program'] });
    const command = cmd();
    const context = contextFor(engine, command);
    const request = prepareTestimony(context);
    expect(context.options.map(o => o.id)).toContain('custody-referral');
    expect(optionEnum(request)).toEqual(['statement', 'custody-referral']);
    expect(request.prompt).toContain('Clerk\'s running order');
    expect(request.prompt).toContain('Prefer custody-referral');
    expect(request.prompt).not.toContain(context.brief);
    expect(request.prompt).not.toMatch(/07:42|08:16|17:40|crate #11|S-441|wanted the press to leave/i);
    const neutral = request.parse(JSON.stringify({ option: 'statement', placements: {}, answer: 'I would rather discuss the running order.' }));
    expect(neutral.answer).toBe('I would rather discuss the running order.');
    engine.commit(witnessCommit(command, context, neutral));
    book = engine.getNotebook('sato', null);
    expect(book.leads.some(l => l.id === 'clerk')).toBe(false);
    expect(book.tips).not.toContain('ask-clerk');

    const follow = cmd('Where can I find the custody records?');
    const followContext = contextFor(engine, follow);
    const followRequest = prepareTestimony(followContext);
    expect(optionEnum(followRequest)).toEqual(['statement', 'custody-referral']);
    const parsed = followRequest.parse(JSON.stringify(referral));
    const state = engine.commit(witnessCommit(follow, followContext, parsed));
    const turn = state.statements?.sato?.at(-1);
    expect(turn?.answer).toBe("The clerk has the official custody copy. Ask to see the ceremony packet.");
    expect(turn?.answer).toBe(turn?.line);
    expect(state.evidence).not.toContain('handoff');
    expect(state.evidence).not.toContain('transfer');
    expect(state.evidence).not.toContain('bulletin');
    expect(state.tips).toContain('ask-clerk');
    expect(state.signed).not.toContain('sato');
    book = engine.getNotebook('sato', null);
    expect(book.leads.some(l => l.id === 'clerk')).toBe(true);
    expect(resolveLeadStatus('clerk', book)).toEqual({ gate: null, bypassLabel: 'Tip from Sato' });
    expect(getInterviewSuggestions(book, 'sato').some(s => s.question === PUBLIC_QUESTION)).toBe(false);
    expect(engine.search('clerk').addedIds).toContain('handoff');
  });

  it('filters unrelated and unshown free-text choices before parsing or direct commit', async () => {
    const engine = await freshEngine();
    const scenarios = [
      cmd('Good morning.'), cmd('What will the running order be?'), cmd('What happened to the capsule?'),
      cmd('Why did you change the custody record?'), cmd('Could you repeat that?'), cmd(PUBLIC_QUESTION, []),
    ];
    for (const command of scenarios) {
      const context = contextFor(engine, command);
      const request = prepareTestimony(context);
      expect(optionEnum(request)).not.toContain('custody-referral');
      expect(request.prompt).not.toContain('direct the investigator to the clerk');
      expect(() => request.parse(JSON.stringify(referral))).toThrow(/unavailable tactic/i);
      expect(() => witnessCommit(command, context, referral)).toThrow(/unrelated to the question/i);
    }
    const mixed = cmd('Who keeps the official custody papers and why did you send the bulletin?');
    expect(optionEnum(prepareTestimony(contextFor(engine, mixed)))).toContain('hold-program');
    expect(optionEnum(prepareTestimony(contextFor(engine, mixed)))).toContain('custody-referral');
    expect(engine.getState().tips).not.toContain('ask-clerk');
  });

  it('keeps the source-backed question available after an identical unshown question, but not after showing the source', async () => {
    const engine = await freshEngine();
    const unshown = cmd(PUBLIC_QUESTION, []);
    const initial = contextFor(engine, unshown);
    engine.commit(witnessCommit(unshown, initial, prepareTestimony(initial).parse(JSON.stringify({ option: 'statement', placements: {}, answer: 'I would need to see the running order.' }))));
    expect(getInterviewSuggestions(engine.getNotebook('sato', null), 'sato')[0]).toEqual({ question: PUBLIC_QUESTION, cards: ['program'] });
    const shown = cmd();
    const context = contextFor(engine, shown);
    engine.commit(witnessCommit(shown, context, prepareTestimony(context).parse(JSON.stringify({ option: 'statement', placements: {}, answer: 'I cannot confirm more than the approved ceremony.' }))));
    expect(getInterviewSuggestions(engine.getNotebook('sato', null), 'sato').some(s => s.question === PUBLIC_QUESTION)).toBe(false);
  });

  it('does not suggest a redundant referral when documentary routes or prior tips are available, keeps scoped Reply', async () => {
    const engine = await freshEngine();
    engine.search('maintenance');
    expect(getInterviewSuggestions(engine.getNotebook('sato', null), 'sato').some(s => s.question === PUBLIC_QUESTION)).toBe(false);
    engine.search('clerk');
    engine.search('press');
    const shown = cmd(PUBLIC_QUESTION, ['program', 'handoff']);
    const context = contextFor(engine, shown);
    expect(context.options.map(o => o.id)).not.toContain('custody-referral');
    expect(optionEnum(prepareTestimony(context))).not.toContain('custody-referral');
    const question = { ...shown, mode: 'reply' as const, question: '', show: ['handoff', 'bulletin'] };
    const replyContext = contextFor(engine, question);
    const request = prepareTestimony(replyContext);
    expect(replyContext.challenge).toBe("Public draft: You signed for the crate before telling the press it disappeared during Arthur's shift. Reply only to the public finding.");
    expect(optionEnum(request)).toContain('sign-custody');
    expect(optionEnum(request)).not.toContain('custody-referral');
    expect(optionEnum(request)).not.toContain('dispute-motive');
    expect(request.prompt).not.toContain('custody-referral');
  });
});
