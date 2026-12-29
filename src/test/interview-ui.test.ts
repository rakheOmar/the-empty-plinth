import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InterviewComposer, type InterviewComposerProps } from '@/components/InterviewComposer';
import { InterviewView, type InterviewViewProps } from '@/components/InterviewView';
import { TooltipProvider } from '@/components/ui/tooltip';
import { sampleNotebook } from './notebook-fixture';

const noop = () => {};
const composerProps: InterviewComposerProps = {
  notebook: sampleNotebook(),
  witness: 'arthur',
  mode: 'ask',
  stance: 'press',
  question: '',
  confrontSlot: '1844-operator',
  pinned: [],
  pinOpen: false,
  canSend: false,
  interviewBusy: false,
  onChangeQuestion: noop,
  onChangeMode: noop,
  onChangeStance: noop,
  onSetPinOpen: noop,
  onTogglePin: noop,
  onUnpin: noop,
  onSend: noop,
};

function composer(overrides: Partial<InterviewComposerProps> = {}) {
  return renderToStaticMarkup(createElement(InterviewComposer, { ...composerProps, ...overrides }));
}

function record(overrides: Partial<InterviewViewProps> = {}) {
  const props: InterviewViewProps = {
    notebook: sampleNotebook(),
    witness: 'arthur',
    busy: false,
    interviewBusy: false,
    canRetry: false,
    onSelectWitness: noop,
    onAskStarter: noop,
    onRequestAccept: noop,
    onRequestDecline: noop,
    onRetry: noop,
    ...overrides,
  };
  return renderToStaticMarkup(createElement(TooltipProvider, null, createElement(InterviewView, props)));
}

describe('interview presentation states', () => {
  it('gives an offline novice a documentary route without removing the interview controls', () => {
    const html = record({ modelHealth: 'offline', onOpenLeads: noop });
    expect(html).toContain('You can keep investigating through the documents.');
    expect(html).toContain('Search records');
    expect(record({ modelHealth: 'online' })).not.toContain('The witness model is offline');
  });
  it('gives a beginner a direct documentary next step after an opening question', () => {
    const notebook = sampleNotebook();
    notebook.transcript.arthur = [{ witness: 'arthur', pass: 1, question: 'Tell me about your shift.', answer: 'I worked the desk.', line: '', shown: [], board: {} }];
    const overrides = { notebook, modelHealth: 'online' as const, onOpenLeads: noop };
    expect(record(overrides)).toContain('Check open leads');
    expect(record({ ...overrides, interviewBusy: true })).not.toContain('Check open leads');
    expect(record({ ...overrides, modelHealth: 'offline' })).not.toContain('Check open leads');
    expect(record({ ...overrides, closed: true })).not.toContain('Check open leads');
    notebook.leads = [];
    expect(record(overrides)).not.toContain('Check open leads');
  });
  it('keeps the normal composer quiet and labels its real controls', () => {
    const html = composer();
    expect(html).toContain('aria-label="Question for Arthur"');
    expect(html).toContain('aria-label="Interview mode"');
    expect(html).toContain('aria-label="Interview stance"');
    expect(html).toContain('aria-label="Attach exhibits (0 attached)"');
    expect(html).not.toContain('class="interview-attach-count"');
    expect(html).not.toContain('id="question-budget"');
    expect(html).toMatch(/aria-label="Send question"[^>]*disabled/);
    expect(html).not.toContain('data-changing="true"');
  });

  it('shows the actual UTF-8 boundary before exceeding it without changing the send guard', () => {
    const near = composer({ question: '例'.repeat(140), canSend: true });
    expect(near).toContain('420/500');
    expect(near).toContain('aria-describedby="question-budget"');
    expect(near).not.toContain('aria-invalid="true"');
    const exact = composer({ question: 'é'.repeat(250), canSend: true });
    expect(exact).toContain('500/500');
    expect(exact).not.toContain('aria-invalid="true"');
    const over = composer({ question: 'é'.repeat(250) + 'a', canSend: true });
    expect(over).toContain('501/500');
    expect(over).toContain('aria-invalid="true"');
    expect(over).toContain('Shorten the question.');
    expect(over).not.toMatch(/aria-label="Send question"[^>]*disabled/);
  });

  it('does not apply the question byte budget to a non-ask action', () => {
    const html = composer({ mode: 'confront', question: 'a'.repeat(501), canSend: true });
    expect(html).toContain('Confront 18:44 · panel operator');
    expect(html).toContain('aria-label="Send confront action"');
    expect(html).not.toContain('id="question-budget"');
    expect(html).not.toContain('id="question"');
  });

  it('counts only resolved exhibits and does not replay old attachment motion on remount', () => {
    const html = composer({ pinned: ['accession', 'no-such-card'] });
    expect(html).toContain('aria-label="Attach exhibits (1 attached)"');
    expect(html).toContain('aria-label="Detach Accession card"');
    expect(html).toContain('class="interview-attach-count">1</span>');
    expect(html).not.toContain('data-added="true"');
  });

  it('uses genuine pending state and keeps the submit control disabled', () => {
    const html = composer({ question: 'A question', interviewBusy: true, canSend: false });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-pending="true"');
    expect(html).toMatch(/aria-label="Interview action in progress"[^>]*disabled/);
    expect(html).toContain('composer-working-label" aria-hidden="true"');
  });

  it('displays an identical canonical formal answer exactly once as a recorded statement', () => {
    const notebook = sampleNotebook();
    const line = 'Tom left a carton for this morning. Look behind the lobby coat rack.';
    notebook.transcript.arthur = [{
      witness: 'arthur', pass: 1, option: 'trace-carton', question: 'Who brought the carton?',
      answer: line, line, shown: ['accession'], board: {},
    }];
    const html = record({ notebook });
    expect(html).toContain('Recorded statement');
    expect(html.match(/Tom left a carton for this morning\./g)).toHaveLength(1);
    expect(html).not.toContain('Arthur Bell · Dialogue');
    expect(html).toContain('Who brought the carton?');
  });

  it('renders reconnectable testimony and the signed correction offer without historical entry motion', () => {
    const notebook = sampleNotebook();
    notebook.transcript.arthur = [{
      witness: 'arthur', pass: 1, question: 'Where were you?', answer: 'At the desk.', line: 'I was at the desk.',
      shown: ['accession'], board: {},
    }];
    const html = record({ notebook, canRetry: true });
    expect(html).toContain('role="log"');
    expect(html).toContain('At the desk.');
    expect(html).toContain('Recorded statement');
    expect(html).toContain('I was at the desk.');
    expect(html).toContain('Accession card');
    expect(html).toContain('Retry once');
    expect(html).not.toContain('data-arriving="true"');
    notebook.offered = true;
    const offer = record({ notebook, witness: 'june' });
    expect(offer).toContain('aria-label="Confidentiality offer"');
    expect(offer).toContain('Accept offer');
    expect(offer).not.toContain('data-arriving="true"');
  });
});

it('does not show a protected correction among attachments, even if a stale pin references it', () => {
  const notebook = sampleNotebook();
  notebook.protected = true;
  notebook.cards.push({ id: 'correction', title: 'Confidential signed correction', text: 'Private record', facts: [] });
  const html = composer({ notebook, pinned: ['accession', 'correction'], pinOpen: true });
  expect(html).toContain('Attach exhibits (1 attached)');
  expect(html).toContain('Detach Accession card');
  expect(html).not.toContain('Detach Confidential signed correction');
  expect(html).not.toContain('pin-correction');
});
