import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CompareView } from '@/components/CompareView';
import { compareVerbalRecords, differingParts } from '@/lib/pass-comparison';
import type { Testimony, WitnessId } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const record = (pass: 1 | 2, data: Partial<Testimony> = {}): Testimony => ({
  witness: 'june', pass, shown: [], board: {}, ...data,
});

describe('actual witness pass comparison', () => {
  it('matches only unambiguous repeated questions, including normalized casing and punctuation', () => {
    const history = [
      record(1, { question: 'Where were you?', answer: 'At the desk.' }),
      record(1, { question: 'What happened?', answer: 'I was nearby.' }),
      record(1, { question: 'What happened?', answer: 'I do not know.' }),
      record(2, { question: '  WHERE   WERE YOU! ', answer: 'At the panel.' }),
      record(2, { question: 'what happened?', answer: 'I saw a carton.' }),
      record(2, { question: 'Who helped?', answer: 'Ask them.' }),
      record(2, { witness: 'sato', question: 'Where were you?', answer: 'Other witness.', shown: ['private'] }),
      record(1, { board: { '1844-arthur': 'desk' } }),
    ];
    const compared = compareVerbalRecords(history, 'june');
    expect(compared.firstCount).toBe(3);
    expect(compared.secondCount).toBe(3);
    expect(compared.matched).toHaveLength(1);
    expect(compared.matched[0]).toMatchObject({ changed: true });
    expect(compared.matched[0].first.speech).toBe('At the desk.');
    expect(compared.matched[0].second.speech).toBe('At the panel.');
    expect(compared.onlyFirst.map(entry => entry.testimony.question)).toEqual(['What happened?', 'What happened?']);
    expect(compared.onlySecond.map(entry => entry.testimony.question)).toEqual(['what happened?', 'Who helped?']);
  });

  it('keeps even same-option formal statements separate when no explicit question was recorded', () => {
    const first = record(1, { option: 'explain-key', line: 'First exact line.', answer: 'First exact line.', shown: ['duty', 'apprentice-key'] });
    const second = record(2, { option: 'explain-key', line: 'Second exact line.', answer: 'Second exact line.', shown: ['apprentice-key', 'duty'] });
    const comparison = compareVerbalRecords([first, second], 'june');
    expect(comparison.matched).toHaveLength(0);
    expect(comparison.onlyFirst[0]).toMatchObject({ speech: '', recorded: 'First exact line.' });
    expect(comparison.onlySecond[0]).toMatchObject({ speech: '', recorded: 'Second exact line.' });
    const matchedQuestions = compareVerbalRecords([
      { ...first, question: 'Why did you leave?' },
      { ...second, question: 'Why did you leave?' },
    ], 'june');
    expect(matchedQuestions.matched).toHaveLength(1);
    expect(matchedQuestions.matched[0]).toMatchObject({ changed: true, first: { speech: '', recorded: 'First exact line.' }, second: { speech: '', recorded: 'Second exact line.' } });
  });

  it('renders the paired layout marker for repeated questions even when actual wording is unchanged', () => {
    const notebook = sampleNotebook();
    const first = record(1, { question: 'What did you see?', answer: 'I saw a carton.' });
    const render = () => renderToStaticMarkup(createElement(CompareView, {
      notebook, witness: 'june', closed: true, busy: false, onOpenBoard: vi.fn(), onRequestRewind: vi.fn(),
    }));
    notebook.transcript.june = [first, record(2, { question: 'What did you see?', answer: 'I saw a carton.' })];
    expect(render()).toContain('class="verbal-pass-pair"');
    expect(render()).toContain('Same wording');

    notebook.transcript.june = [first, record(2, { question: 'Who was there?', answer: 'I saw a carton.' })];
    expect(render()).not.toContain('class="verbal-pass-pair"');
    notebook.transcript.june = [first, { ...first, answer: 'Only one pass.' }, record(2, { question: 'What did you see?', answer: 'I saw a carton.' })];
    expect(render()).not.toContain('class="verbal-pass-pair"');
  });

  it('retains original text exactly, highlighting only nonshared spans rather than declaring a contradiction', () => {
    expect(differingParts('At the desk.', 'At the panel.')).toEqual(['At the ', 'desk', '.']);
    expect(differingParts('At the panel.', 'At the desk.')).toEqual(['At the ', 'panel', '.']);
    expect(differingParts('A😀B', 'A🙂B')).toEqual(['A', '😀', 'B']);
    for (const [a,b] of [['same','same'], ['A',''], ['first','second'], ['前😀後','前🙂後']]) {
      expect(differingParts(a,b).join('')).toBe(a);
      expect(differingParts(b,a).join('')).toBe(b);
    }
  });

  it('shows actual selected witness answers with shown-exhibit titles, separates Arthur board, and stays read-only after filing', () => {
    const notebook = sampleNotebook();
    notebook.passes = [{ pass: 1, board: { '1844-arthur': 'desk' } }];
    notebook.cards.push({ id: 'correction', title: 'Private personnel correction', text: 'Hidden private detail', facts: [] });
    notebook.protected = true;
    notebook.transcript.june = [
      record(1, { question: 'Where were you?', answer: 'At the desk.', shown: ['accession'] }),
      record(2, { question: 'Where were you?', answer: 'At the panel.', shown: ['correction'] }),
      record(2, { question: 'What did you see?', answer: 'A carton.' }),
    ];
    notebook.transcript.arthur = [record(1, { witness: 'arthur', question: 'Who?', answer: 'Arthur only.' })];
    const callbacks = { onOpenBoard: vi.fn(), onRequestRewind: vi.fn() };
    const view = (witness: WitnessId, closed = true) => renderToStaticMarkup(createElement(CompareView, {
      notebook, witness, closed, busy: false, ...callbacks,
    }));
    const june = view('june');
    expect(june).toContain('June Bell’s witness statements');
    expect(june).toContain('Recorded door placements · Arthur Bell');
    expect(june).toContain('class="verbal-pass-pair"');
    expect(june).toContain('Different wording');
    expect(june).toContain('Exhibits differ');
    expect(june).toContain('<mark>desk</mark>');
    expect(june).toContain('<mark>panel</mark>');
    expect(june).toContain('Private personnel correction');
    expect(june).toContain('Not shareable');
    expect(june).toContain('A carton.');
    expect(june).not.toContain('Hidden private detail');
    expect(june).not.toContain('Arthur only.');
    expect(june).not.toContain('Start second pass');
    expect(june).not.toContain('Prepare same question');
    expect(callbacks.onRequestRewind).not.toHaveBeenCalled();
    const arthur = view('arthur');
    expect(arthur).toContain('Arthur Bell’s witness statements');
    expect(arthur).toContain('Arthur only.');
    expect(arthur).not.toContain('class="verbal-pass-pair"');
    expect(arthur).not.toContain('At the panel.');
    const sato = view('sato');
    expect(sato).toContain('Mina Sato’s witness statements');
    expect(sato).toContain('No verbal responses recorded');
    expect(sato).not.toContain('class="verbal-pass-pair"');
  });
});
