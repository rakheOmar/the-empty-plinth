import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InterviewView, type InterviewViewProps } from '@/components/InterviewView';
import { TooltipProvider } from '@/components/ui/tooltip';
import { STARTER_QUESTIONS } from '@/lib/constants';
import { getDeskGuidance, getInterviewSuggestions } from '@/lib/investigation-guidance';
import caseData from '@/data/empty-plinth.json';
import type { Notebook, Testimony, WitnessId } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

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
    onAskStarter: noop,
    onRequestAccept: noop,
    onRequestDecline: noop,
    onRetry: noop,
  };
  return renderToStaticMarkup(createElement(TooltipProvider, null, createElement(InterviewView, props)));
}

describe('source-aware interview guidance', () => {
  it('offers only neutral questions before case-specific evidence has been learned', () => {
    const notebook = freshCase();
    expect(getInterviewSuggestions(null, 'arthur')).toEqual([]);
    const arthur = getInterviewSuggestions(notebook, 'arthur');
    const sato = getInterviewSuggestions(notebook, 'sato');
    expect(arthur.map((suggestion) => suggestion.question)).toEqual(STARTER_QUESTIONS.arthur);
    expect(sato.map((suggestion) => suggestion.question)).toEqual(STARTER_QUESTIONS.sato);
    expect([...arthur, ...sato].every((suggestion) => suggestion.cards.length === 0)).toBe(true);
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
