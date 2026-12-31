import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeskView } from '@/components/DeskView';
import { InterviewComposer } from '@/components/InterviewComposer';
import { InterviewView, type InterviewViewProps } from '@/components/InterviewView';
import { TooltipProvider } from '@/components/ui/tooltip';
import { STARTER_QUESTIONS } from '@/lib/constants';
import { getCustodyReplyGuidance, isCustodyReplyReady, getDeskGuidance, getInterviewSuggestions } from '@/lib/investigation-guidance';
import caseData from '@/data/empty-plinth.json';
import type { InterviewCommand, Notebook, Testimony, WitnessId } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createBloodEngine } from '@/lib/blood-engine';
import { canExecuteInterview, canSendInterview, createInitialState, gameReducer } from '@/state/game-machine';

function freshCase(): Notebook {
  const notebook = sampleNotebook();
  notebook.cards = [];
  addCards(notebook, caseData.initial);
  notebook.findings = notebook.findings.map((finding) => ({ ...finding, available: false, status: 'Open' }));
  return notebook;
}

function addCards(notebook: Notebook, ids: readonly string[]): void {
  for (const id of ids) {
    const card = caseData.cards.find((entry) => entry.id === id);
    if (!card) throw new Error(`Unknown fixture card: ${id}`);
    if (!notebook.cards.some((entry) => entry.id === id)) {
      notebook.cards.push({ id, title: card.title, text: card.text, facts: [] });
    }
  }
}

function addTurn(notebook: Notebook, witness: WitnessId, question: string, pass = 1): void {
  const turn: Testimony = { witness, question, pass, answer: 'An answer.', shown: [], board: {} };
  notebook.transcript[witness].push(turn);
}

function renderRecord(notebook: Notebook, witness: WitnessId): string {
  const noop = () => {};
  const props: InterviewViewProps = {
    notebook,
    witness,
    busy: false,
    interviewBusy: false,
    canRetry: false,
    onSelectWitness: noop,
    onPrepareQuestion: noop,
    onRequestAccept: noop,
    onRequestDecline: noop,
    onRetry: noop,
  };
  return renderToStaticMarkup(createElement(TooltipProvider, null, createElement(InterviewView, props)));
}

describe('source-aware interview guidance', () => {
  it('offers public program-backed or neutral questions before any new exhibits have been learned', () => {
    const notebook = freshCase();
    expect(getInterviewSuggestions(null, 'arthur')).toEqual([]);
    const arthur = getInterviewSuggestions(notebook, 'arthur');
    const sato = getInterviewSuggestions(notebook, 'sato');
    expect(arthur.map((suggestion) => suggestion.question)).toEqual(STARTER_QUESTIONS.arthur);
    expect(sato[0]).toEqual({ question: 'Who keeps the official custody papers for this opening?', cards: ['program'] });
    expect(sato.slice(1).map((suggestion) => suggestion.question)).toEqual(STARTER_QUESTIONS.sato.slice(0, 2));
    expect([...arthur, ...sato.slice(1)].every((suggestion) => suggestion.cards.length === 0)).toBe(true);
    expect(arthur.map((suggestion) => suggestion.question).join(' ')).not.toMatch(/carton|override|buzzer|18:42|18:46/i);
    expect(sato.map((suggestion) => suggestion.question).join(' ')).not.toMatch(/bulletin|08:16|07:42|sponsorship/i);
  });

  it('does not expose the key register to locked June or June found only through a witness tip', () => {
    const notebook = freshCase();
    expect(getInterviewSuggestions(notebook, 'june')).toEqual([]);
    const june = notebook.witnesses.find((witness) => witness.id === 'june')!;
    june.available = true;
    notebook.tips = ['ask-june'];
    const suggestions = getInterviewSuggestions(notebook, 'june');
    expect(suggestions.map((suggestion) => suggestion.question)).toEqual(STARTER_QUESTIONS.june);
    expect(suggestions.map((suggestion) => suggestion.question).join(' ')).not.toMatch(/locker key|18:34|19:01|panel/i);
    addCards(notebook, ['apprentice-key']);
    expect(getInterviewSuggestions(notebook, 'june')[0]).toMatchObject({
      question: expect.stringContaining('18:34 and 19:01'),
      cards: ['apprentice-key'],
    });
  });

  it('requires both synchronized exhibits for a cross-record question and labels the sources in the UI', () => {
    const notebook = freshCase();
    addCards(notebook, ['panel']);
    expect(getInterviewSuggestions(notebook, 'arthur').some((suggestion) => suggestion.cards.includes('alley'))).toBe(false);
    expect(renderRecord(notebook, 'arthur')).not.toContain('carton in the exterior footage');
    addCards(notebook, ['alley']);
    expect(getInterviewSuggestions(notebook, 'arthur')[0]).toMatchObject({
      cards: ['panel', 'alley'],
      question: expect.stringContaining('same interval'),
    });
    const html = renderRecord(notebook, 'arthur');
    expect(html).toContain('same interval');
    expect(html).toContain('Attach: Annunciator inspection · Synchronized exterior footage');
  });

  it('reveals Sato-specific timestamps only with the corresponding documentary sources', () => {
    const notebook = freshCase();
    addCards(notebook, ['bulletin']);
    const bulletinPrompts = getInterviewSuggestions(notebook, 'sato');
    expect(bulletinPrompts[0]).toMatchObject({ cards: ['bulletin'], question: expect.stringContaining('08:16') });
    expect(bulletinPrompts.map((suggestion) => suggestion.question).join(' ')).not.toMatch(/07:42|custody acknowledgment|sponsorship/i);
    addCards(notebook, ['handoff']);
    const combined = getInterviewSuggestions(notebook, 'sato');
    expect(combined[0].cards).toEqual(['handoff', 'bulletin']);
    expect(combined.some((suggestion) => suggestion.question.includes('07:42'))).toBe(true);
    expect(combined.some((suggestion) => suggestion.cards.includes('donor-letter'))).toBe(false);
  });

  it('does not suggest showing a confidential correction or pursuing attribution after a promise', () => {
    const notebook = freshCase();
    addCards(notebook, ['panel', 'alley', 'apprentice-key', 'correction', 'runner']);
    const june = notebook.witnesses.find((witness) => witness.id === 'june')!;
    june.available = true;
    notebook.offered = true;
    expect(getInterviewSuggestions(notebook, 'june')).toEqual([]);
    notebook.offered = false;
    notebook.protected = true;
    expect(getInterviewSuggestions(notebook, 'june')).toEqual([]);
    for (const id of ['arthur', 'sato'] as const) {
      const prompts = getInterviewSuggestions(notebook, id);
      expect(prompts.every((suggestion) => !suggestion.cards.includes('correction'))).toBe(true);
      expect(prompts.map((suggestion) => suggestion.question).join(' ')).not.toMatch(/confidential correction|name June|June Bell/i);
    }
  });

  it('does not repeat a question in the same pass, but permits revisiting it in a deliberate second pass', () => {
    const notebook = freshCase();
    addCards(notebook, ['panel', 'alley', 'door', 'duty']);
    const first = getInterviewSuggestions(notebook, 'arthur')[0];
    addTurn(notebook, 'arthur', first.question.toUpperCase().replace(/\?$/, '  '));
    const next = getInterviewSuggestions(notebook, 'arthur');
    expect(next.length).toBeGreaterThan(0);
    expect(next.length).toBeLessThanOrEqual(2);
    expect(next.every((suggestion) => suggestion.cards.length > 0)).toBe(true);
    expect(next.map((suggestion) => suggestion.question)).not.toContain(first.question);
    notebook.witnesses.find((witness) => witness.id === 'arthur')!.pass = 2;
    expect(getInterviewSuggestions(notebook, 'arthur')[0]).toEqual(first);
  });

  it('stops automatic suggestions after a binding statement or when ask is unavailable', () => {
    const notebook = freshCase();
    addCards(notebook, ['handoff', 'bulletin']);
    const sato = notebook.witnesses.find((witness) => witness.id === 'sato')!;
    sato.signed = true;
    expect(getInterviewSuggestions(notebook, 'sato')).toEqual([]);
    sato.signed = false;
    sato.modes = ['question'];
    expect(getInterviewSuggestions(notebook, 'sato')).toEqual([]);
  });
});

describe('novice desk prompts', () => {
  it('gives the same first action at the end of the intro and after skipping it', () => {
    const notebook = freshCase();
    const props = {
      notebook, seatedWitness: 'arthur' as const, renderMode: 'static' as const,
      onIntroNext: vi.fn(), onIntroSkip: vi.fn(), onNavigate: vi.fn(),
    };
    const intro = renderToStaticMarkup(createElement(DeskView, { ...props, introStep: 2 }));
    const desk = renderToStaticMarkup(createElement(DeskView, { ...props, introStep: null }));
    expect(intro).toContain('Start by searching the side-door records');
    expect(intro).toContain('Open side-door lead');
    expect(desk).toContain('Find the time capsule and file what the records prove.');
    expect(desk).toContain('Open side-door lead');

    addCards(notebook, ['transfer']);
    const progressed = renderToStaticMarkup(createElement(DeskView, { ...props, introStep: null }));
    expect(progressed).not.toContain('Open side-door lead');
    expect(progressed).toContain('Check leads');
  });

  it('moves guidance from exploration to verification, never a hidden answer', () => {
    const notebook = freshCase();
    expect(getDeskGuidance(notebook)).toMatch(/Choose a lead.*ask a witness/);
    addCards(notebook, ['door']);
    expect(getDeskGuidance(notebook)).toMatch(/Read a collected exhibit/);
    addTurn(notebook, 'arthur', 'Tell me about your shift.');
    expect(getDeskGuidance(notebook)).toMatch(/testable detail.*exhibit/);
    notebook.findings[0].available = true;
    expect(getDeskGuidance(notebook)).toMatch(/verified finding.*ready to file/);
    notebook.findings[0].blocked = true;
    expect(getDeskGuidance(notebook)).not.toMatch(/ready to file/);
    notebook.filed = true;
    expect(getDeskGuidance(notebook)).toBeNull();
  });
});

describe('right-of-reply source admission and signed custody followups', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function realCase() {
    const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
    const bytes = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    vi.stubGlobal('fetch', async () => new Response(bytes));
    return createBloodEngine();
  }

  it('matches the exact Blood public custody proposition, gates the local control and stale direct/retry commands', async () => {
    const engine = await realCase();
    expect(getCustodyReplyGuidance(engine.getNotebook('sato', null), 'sato', [])).toBeNull();
    engine.search('press');
    expect(getCustodyReplyGuidance(engine.getNotebook('sato', null), 'sato', ['bulletin'])).toBeNull();
    engine.search('clerk');
    const notebook = engine.getNotebook('sato', null);
    const reply = getCustodyReplyGuidance(notebook, 'sato', ['handoff', 'bulletin'])!;
    const context = engine.buildContext({ mode: 'reply', id: 'sato', stance: 'cite-policy', cards: ['handoff', 'bulletin'], slot: '', question: '' });
    const exactProposition = context.challenge?.replace(/^Public draft: /, '').replace(/ Reply only to the public finding\.$/, '');
    expect(reply.proposition).toBe(exactProposition);
    const authoredPair = caseData.witnesses.find(witness => witness.id === 'sato')!.responses.find(response => response.id === 'sign-custody')!.mustShow!;
    expect(reply.records.map(card => card.id)).toEqual(authoredPair);
    const noop = () => {};
    const rendered = renderToStaticMarkup(createElement(InterviewComposer, {
      notebook, witness: 'sato', mode: 'reply', stance: 'cite-policy', question: '', confrontSlot: '1844-operator',
      pinned: [], pinOpen: false, canSend: true, interviewBusy: false,
      onChangeQuestion: noop, onChangeMode: noop, onChangeStance: noop, onSetPinOpen: noop,
      onTogglePin: noop, onUnpin: noop, canClearPins: true, onClearPins: () => true, onSend: noop,
    }));
    const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    expect(rendered).toContain(escaped(exactProposition!));
    for (const cardId of authoredPair) {
      const card = notebook.cards.find(entry => entry.id === cardId)!;
      expect(rendered).toContain(escaped('Attach ' + card.title + ' for custody reply'));
    }
    expect(context.options.map(option => option.id)).toContain('sign-custody');
    expect(context.options.map(option => option.id)).not.toContain('dispute-motive');
    expect(isCustodyReplyReady(notebook, 'arthur', ['handoff', 'bulletin'])).toBe(false);

    let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
    state = gameReducer(state, { type: 'SELECT_WITNESS', witnessId: 'sato' });
    state = gameReducer(state, { type: 'SET_MODE', mode: 'reply' });
    const command = (show: string[]): InterviewCommand => ({
      mode: 'reply', id: 'sato', stance: 'cite-policy', show, slot: '', question: '',
    });
    for (const show of [[], ['bulletin'], ['handoff', 'bulletin', 'accession'], ['handoff', 'bulletin', 'correction']]) {
      expect(canSendInterview({ ...state, pinned: show })).toBe(false);
      expect(canExecuteInterview(state, command(show))).toBe(false);
      expect(gameReducer(state, { type: 'START_OPERATION', id: 1, request: { kind: 'interview', command: command(show) } })).toBe(state);
      const stale = { ...state, lastInterview: { command: command(show), status: 'failed' as const, retried: false } };
      expect(gameReducer(stale, { type: 'START_OPERATION', id: 2, request: { kind: 'retry' } })).toBe(stale);
    }
    const both = ['handoff', 'bulletin'];
    expect(canSendInterview({ ...state, pinned: both })).toBe(true);
    expect(canExecuteInterview(state, command(both))).toBe(true);
  });

  it('allows only new, actually collected motive questions after a real signed custody statement', async () => {
    const engine = await realCase();
    engine.search('press');
    engine.search('clerk');
    engine.commit({ op: 'commit', id: 'sato', mode: 'reply', cards: ['handoff', 'bulletin'], stance: 'cite-policy', choice: 'sign-custody' });
    let notebook = engine.getNotebook('sato', null);
    const sato = notebook.witnesses.find(entry => entry.id === 'sato')!;
    expect(sato.signed).toBe(true);
    expect(sato.canRewind).toBe(false);
    expect(getInterviewSuggestions(notebook, 'sato')).toEqual([]);

    engine.search('archive');
    notebook = engine.getNotebook('sato', null);
    const afterArchive = getInterviewSuggestions(notebook, 'sato');
    expect(afterArchive.map(suggestion => suggestion.cards)).toEqual([['reyes-draft', 'program']]);
    expect(renderRecord(notebook, 'sato')).toContain('Separate motive questions');
    const ctx = engine.buildContext({ mode: 'ask', id: 'sato', stance: 'press', cards: [...afterArchive[0].cards], slot: '', question: afterArchive[0].question });
    expect(ctx.options.map(option => option.id)).toContain('dispute-motive');
    expect(ctx.options.map(option => option.id)).not.toContain('sign-custody');
    engine.search('donor');
    notebook = engine.getNotebook('sato', null);
    const withDonor = getInterviewSuggestions(notebook, 'sato');
    expect(withDonor.map(suggestion => suggestion.cards)).toEqual([['donor-letter', 'reyes-draft'], ['reyes-draft', 'program']]);
    engine.commit({ op: 'commit', id: 'sato', mode: 'ask', cards: [...withDonor[0].cards], stance: 'press', choice: 'dispute-motive', question: withDonor[0].question, answer: 'An objection alone is not proof of donor pressure.' });
    notebook = engine.getNotebook('sato', null);
    const remaining = getInterviewSuggestions(notebook, 'sato');
    expect(remaining).toEqual([withDonor[1]]);
    expect(remaining.every(suggestion => !suggestion.cards.includes('handoff') && !suggestion.cards.includes('bulletin'))).toBe(true);
    notebook.witnesses.find(entry => entry.id === 'sato')!.modes = ['question'];
    expect(getInterviewSuggestions(notebook, 'sato')).toEqual([]);
  });
});

it('labels the Desk count as core findings and does not silently count optional panel identification', () => {
  const notebook = sampleNotebook();
  notebook.findings.push({
    id: 'public-june', title: 'Optional corroborated identity', proof: 'corroborated',
    available: true, blocked: false, status: 'corroborated',
  });
  const props = {
    notebook, seatedWitness: 'arthur' as const, introStep: null, renderMode: 'static' as const,
    onIntroNext: vi.fn(), onIntroSkip: vi.fn(), onNavigate: vi.fn(),
  };
  const html = renderToStaticMarkup(createElement(DeskView, props));
  expect(html).toContain('Core findings');
  expect(html).toContain('<strong>1</strong> of 2<span class="sr-only"> core findings</span> verified');
  expect(html).not.toContain('Optional corroborated identity');
  const filed = renderToStaticMarkup(createElement(DeskView, { ...props, closed: true }));
  expect(filed).toContain('Core findings at filing');
});

it('introduces real desk shortcuts beside the main actions only during an open 3D investigation', () => {
  const props = {
    notebook: sampleNotebook(), seatedWitness: 'arthur' as const, introStep: null,
    renderMode: '3d' as const, onIntroNext: vi.fn(), onIntroSkip: vi.fn(), onNavigate: vi.fn(),
  };
  const hint = 'In 3D, the file tray opens Leads and the witness chair opens Interview. The notebook tabs work too.';
  const html = renderToStaticMarkup(createElement(DeskView, props));
  expect(html).toContain(hint);
  expect(html.indexOf(hint)).toBeGreaterThan(html.indexOf('Talk to Arthur'));
  expect(html.indexOf(hint)).toBeLessThan(html.indexOf('Opening record'));
  expect(html).not.toContain('Select an object on the desk');
  for (const inactive of [
    { renderMode: 'static' as const },
    { introStep: 0 as const },
    { introStep: 1 as const },
    { introStep: 2 as const },
    { closed: true },
  ]) {
    const hidden = renderToStaticMarkup(createElement(DeskView, { ...props, ...inactive }));
    expect(hidden).not.toContain(hint);
    expect(hidden).not.toContain('Select an object on the desk');
  }
});
