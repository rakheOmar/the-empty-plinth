import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InterviewComposer, type InterviewComposerProps } from '@/components/InterviewComposer';
import { InterviewView, type InterviewViewProps } from '@/components/InterviewView';
import { InterviewPendingControl } from '@/components/InterviewPendingControl';
import { ToastBanner } from '@/components/ToastBanner';
import { Workbench } from '@/components/Workbench';
import { CanvasHud } from '@/components/CanvasHud';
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
  canClearPins: true,
  onClearPins: () => true,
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
    onPrepareQuestion: noop,
    onRequestAccept: noop,
    onRequestDecline: noop,
    onRetry: noop,
    ...overrides,
  };
  return renderToStaticMarkup(createElement(TooltipProvider, null, createElement(InterviewView, props)));
}

describe('interview presentation states', () => {
  it('identifies the selected confrontation by the exact timestamp', () => {
    const html = composer({ mode: 'confront' });
    expect(html).toContain('title="Confront 18:44:30 · panel operator"');
    expect(html).toContain('>Confront 18:44:30 · panel operator<');
  });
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
    expect(html).toMatch(/<textarea[^>]*id="question"[^>]*rows="2"/);
    expect(html).toMatch(/enterkeyhint="send"/i);
    expect(html).toContain('Shift+Enter adds a new line.');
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
    expect(near).toContain('aria-describedby="question-keyboard-hint question-budget"');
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
    expect(html).toContain('Confront 18:44:30 · panel operator');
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

  it('offers one explicit clear control for resolved attachments, not an implicit draft reset', () => {
    expect(composer()).not.toContain('Clear attachments');
    const attached = composer({ pinned: ['accession'], question: 'Where was the box?' });
    expect(attached).toContain('Clear attachments (1)');
    expect(attached).toContain('Your question and evidence collection stay unchanged.');
    expect(attached).toContain('Where was the box?');
    const busy = composer({ pinned: ['accession'], canClearPins: false, interviewBusy: true });
    expect(busy).toMatch(/<button(?=[^>]*class="[^"]*interview-clear-attachments)(?=[^>]*disabled="")[^>]*>/);
  });

  it('uses genuine pending state and keeps the submit control disabled', () => {
    const html = composer({ question: 'A question', interviewBusy: true, canSend: true });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-pending="true"');
    expect(html).toMatch(/aria-label="Interview action in progress"[^>]*disabled/);
    expect(html).toContain('composer-working-label" aria-hidden="true"');
  });

  it('exposes a separate cancellation control named for the admitted witness, never a cancel after commit', () => {
    const pending = renderToStaticMarkup(createElement(InterviewPendingControl, { witness: 'arthur', onCancel: noop }));
    expect(pending).toContain('Arthur Bell');
    expect(pending).toContain('Waiting for testimony');
    expect(pending).toMatch(/<button[^>]+interview-cancel-button[^>]*>.*Cancel interview<\/button>/);
    expect(pending).not.toContain('disabled=""');
    const finishing = renderToStaticMarkup(createElement(InterviewPendingControl, { witness: 'arthur' }));
    expect(finishing).toContain('Finishing interview');
    expect(finishing).not.toContain('Cancel interview');
    const announcement = renderToStaticMarkup(createElement(ToastBanner, { toast: { type: 'info', text: 'Interview cancelled. No testimony was recorded.' }, onDismiss: noop }));
    expect(announcement).toContain('role="status"');
    expect(announcement).toContain('archival-alert-info');
    expect(announcement).not.toContain('archival-alert-error');
  });

  it('keeps current operation and neutral cancellation feedback outside the scrollable notebook, including the collapsed HUD', () => {
    const pending = createElement(InterviewPendingControl, { witness: 'arthur', onCancel: noop });
    const toast = { type: 'info' as const, text: 'Interview cancelled. No testimony was recorded.' };
    const renderWorkbench = (operationControl?: typeof pending, notification: typeof toast | null = null) => renderToStaticMarkup(createElement(TooltipProvider, null, createElement(Workbench, {
      route: 'board', layout: 'open', meta: '', toast: notification, panelRef: { current: null }, workbenchRef: { current: null },
      onNavigate: noop, onCollapse: noop, onReopen: noop, onToggleSheet: noop, onDismissToast: noop, operationControl,
      children: 'Reconstruction board content',
    })));
    expect(renderWorkbench(pending)).toMatch(/<\/main><div class="wb-composer-wrap">.*Cancel interview/);
    const cancelled = renderWorkbench(undefined, toast);
    expect(cancelled).toMatch(/<\/main><div class="wb-composer-wrap">.*Interview cancelled/);
    expect(cancelled.match(/Interview cancelled/g)).toHaveLength(1);
    const hud = renderToStaticMarkup(createElement(TooltipProvider, null, createElement(CanvasHud, {
      route: 'board', modelHealth: 'busy', modelMessage: 'Thinking…', renderMode: 'static', renderReason: '', muted: true,
      progressMessage: '', onToggleMute: noop, onSetRenderMode: noop, operationControl: pending,
    })));
    expect(hud).toMatch(/class="hud-operation">.*Cancel interview/);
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
    expect(html).not.toContain('New response · View');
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

describe('custody Reply mode', () => {
  function custodyNotebook() {
    const notebook = sampleNotebook();
    notebook.witnesses.find(witness => witness.id === 'sato')!.modes = ['ask', 'question', 'reply'];
    notebook.cards.push(
      { id: 'handoff', title: 'Single-item custody acknowledgment', text: 'Sato acknowledged custody before the bulletin', facts: [] },
      { id: 'bulletin', title: 'Reporter’s bulletin copy', text: 'A later bulletin', facts: [] },
    );
    return notebook;
  }

  it('shows the precise public custody proposition and explicitly requires both held records before send', () => {
    const notebook = custodyNotebook();
    const empty = composer({ notebook, witness: 'sato', mode: 'reply', canSend: true });
    expect(empty).toContain('Public custody draft');
    expect(empty).toContain('You signed for the crate before telling the press it disappeared');
    expect(empty).toContain('Put the custody draft to Sato');
    expect(empty).toContain('Attach Single-item custody acknowledgment for custody reply');
    expect(empty).toContain('Reporter’s bulletin copy');
    expect(empty).toMatch(/aria-label="Send reply action"[^>]*disabled/);
    const single = composer({ notebook, witness: 'sato', mode: 'reply', pinned: ['handoff'], canSend: true });
    expect(single).toContain('Detach Single-item custody acknowledgment for custody reply');
    expect(single).toMatch(/aria-label="Send reply action"[^>]*disabled/);
    const pair = composer({ notebook, witness: 'sato', mode: 'reply', pinned: ['handoff', 'bulletin'], canSend: true });
    expect(pair).toContain('Both public records attached. Reply concerns custody only.');
    expect(pair).not.toMatch(/aria-label="Send reply action"[^>]*disabled/);
    expect(pair).not.toContain('floating-pin-chips');
  });

  it('prevents extra or private attachments from being sent as the custody reply and allows clearing them explicitly', () => {
    const notebook = custodyNotebook();
    notebook.protected = true;
    notebook.cards.push({ id: 'correction', title: 'Confidential correction', text: 'Private text', facts: [] });
    const html = composer({ notebook, witness: 'sato', mode: 'reply', pinned: ['handoff', 'bulletin', 'accession', 'correction'], canSend: true });
    expect(html).toContain('Remove unrelated attachments before sending.');
    expect(html).toContain('Remove other attachments (2)');
    expect(html).not.toContain('Confidential correction');
    expect(html).not.toContain('Private text');
    expect(html).toMatch(/aria-label="Send reply action"[^>]*disabled/);
  });

  it('does not reveal a custody draft before the corresponding records or mode are actually available', () => {
    const html = composer({ witness: 'sato', mode: 'reply', canSend: true });
    expect(html).toContain('Reply unavailable');
    expect(html).not.toContain('You signed for the crate');
    expect(html).not.toContain('custody acknowledgment');
    expect(html).toMatch(/aria-label="Send reply action"[^>]*disabled/);
  });
});

it('labels suggested questions as editable drafts with their intended attachments before sending', () => {
  const notebook = sampleNotebook();
  notebook.cards.push(
    { id: 'door', title: 'West door and annunciator log', text: 'West door record', facts: [] },
    { id: 'duty', title: 'Signed duty sheet', text: 'Duty record', facts: [] },
  );
  const html = record({ notebook });
  expect(html).toContain('Choose a draft to replace your current question and attachments.');
  expect(html).toContain('Review or edit it, then Send.');
  expect(html).toContain('aria-label="Draft this question:');
  expect(html).toContain('Attach: West door and annunciator log · Signed duty sheet');
  expect(html).toContain('starter-draft-cta');
  expect(record()).toContain('No exhibits');
});
