import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BoardView } from '@/components/BoardView';
import { CastView } from '@/components/CastView';
import { CompareView } from '@/components/CompareView';
import { DeskView } from '@/components/DeskView';
import { InterviewView } from '@/components/InterviewView';
import { LeadsView } from '@/components/LeadsView';
import { TimelineView } from '@/components/TimelineView';
import { sampleNotebook } from './notebook-fixture';

const noop = vi.fn();

describe('closed-case read-only views', () => {
  it('shows recorded placements without challenge, submit, attach or pending-mutation controls', () => {
    const notebook = sampleNotebook();
    notebook.board = { '1844-arthur': 'alley' };
    const html = renderToStaticMarkup(createElement(BoardView, {
      notebook, closed: true, busy: true, draftBoard: { '1844-operator': 'Arthur' }, confrontSlot: '1844-arthur',
      pinned: [], onTogglePin: noop, onOpenLeads: noop, onChangeSlot: noop, onChangeConfrontSlot: noop,
      onConfront: noop, onAskArthurReconstruct: noop, onSubmitBoard: noop, onRequestRewind: noop,
    }));
    expect(html).toContain('Recorded placements, read only');
    expect(html).toContain('alley');
    expect(html).not.toContain('Challenge slot');
    expect(html).not.toContain('Confront Arthur');
    expect(html).not.toContain('Save sketch');
    expect(html).not.toContain('Updating case record');
    expect(html).not.toContain('role="combobox"');
  });

  it('distinguishes an empty current pass from having never recorded a reconstruction', () => {
    const notebook = sampleNotebook();
    notebook.filed = true;
    notebook.pass = 2;
    notebook.witnesses[0].pass = 2;
    notebook.passes = [{ pass: 1, board: { '1842-arthur': 'desk' } }];
    const render = () => renderToStaticMarkup(createElement(BoardView, {
      notebook, closed: true, busy: false, draftBoard: {}, confrontSlot: '1844-arthur',
      pinned: [], onTogglePin: noop, onOpenLeads: noop, onChangeSlot: noop, onChangeConfrontSlot: noop,
      onConfront: noop, onAskArthurReconstruct: noop, onSubmitBoard: noop, onRequestRewind: noop,
    }));
    const earlier = render();
    expect(earlier).toContain('No reconstruction in the current pass');
    expect(earlier).toContain('Earlier recorded account remains in Passes.');
    expect(earlier).not.toContain('filed without recording');
    expect(earlier).not.toContain('Challenge slot');
    expect(earlier).not.toContain('Save sketch');
    const comparison = renderToStaticMarkup(createElement(CompareView, {
      notebook, closed: true, witness: 'arthur', busy: false, onOpenBoard: noop, onRequestRewind: noop,
    }));
    expect(comparison).toContain('Recorded door placements');
    expect(comparison).toContain('desk');

    notebook.passes = [];
    expect(render()).toContain('The case was filed without recording a door reconstruction.');
    notebook.passes = [{ pass: 1, board: {} }];
    expect(render()).not.toContain('Earlier recorded account remains in Passes.');
  });

  it('shows an unopened lead as unpursued rather than searchable and omits stale discovery actions', () => {
    const notebook = sampleNotebook();
    const html = renderToStaticMarkup(createElement(LeadsView, {
      notebook, closed: true, busy: false, lastDiscovery: {
        leadId: 'security', cards: [{ id: 'door', title: 'Stale discovery', text: 'Record', facts: [] }],
      },
      onSearch: noop, onGateMistake: noop, onDismissDiscovery: noop, onOpenEvidence: noop, onAttachAndInterview: noop,
    }));
    expect(html).toContain('Case closed');
    expect(html).toContain('Unpursued leads at filing');
    expect(html).toContain('Check door records');
    expect(html).not.toContain('data-action="search"');
    expect(html).not.toContain('data-action="verify"');
    expect(html).not.toContain('Add exhibits &amp; ask');
    expect(html).not.toContain('Stale discovery');
  });

  it('keeps recorded witness dialogue while refusing new suggestions, retries or bargains', () => {
    const notebook = sampleNotebook();
    notebook.offered = true;
    notebook.witnesses.find(witness => witness.id === 'june')!.available = true;
    notebook.transcript.june = [{ witness: 'june', pass: 1, question: 'Why were you there?', answer: 'A recorded answer.', shown: [], board: {} }];
    const html = renderToStaticMarkup(createElement(TooltipProvider, null, createElement(InterviewView, {
      notebook, witness: 'june', closed: true, busy: false, interviewBusy: true, canRetry: true, modelHealth: 'offline',
      onSelectWitness: noop, onPrepareQuestion: noop, onRequestAccept: noop, onRequestDecline: noop, onRetry: noop,
      onOpenLeads: noop,
    })));
    expect(html).toContain('A recorded answer.');
    expect(html).toContain('review only');
    expect(html).not.toContain('Follow up on the record');
    expect(html).not.toContain('Suggested questions');
    expect(html).not.toContain('Accept offer');
    expect(html).not.toContain('Retry once');
    expect(html).not.toContain('Interview action in progress');
    expect(html).not.toContain('Search records');
  });

  it('offers closed-case review on the desk, never a new interview or lead search', () => {
    const html = renderToStaticMarkup(createElement(DeskView, {
      closed: true, notebook: sampleNotebook(), introStep: 0, seatedWitness: 'arthur', renderMode: 'static',
      onIntroNext: noop, onIntroSkip: noop, onNavigate: noop,
    }));
    expect(html).toContain('Filed report');
    expect(html).toContain('Review exhibits');
    expect(html).not.toContain('Talk to Arthur');
    expect(html).not.toContain('Check leads');
    expect(html).not.toContain('Begin investigation');
  });

  it('lets players read old passes and cast profiles without another witness pass', () => {
    const notebook = sampleNotebook();
    notebook.witnesses[0].canRewind = true;
    notebook.passes = [{ pass: 1, board: { '1842-arthur': 'desk' } }];
    const comparison = renderToStaticMarkup(createElement(CompareView, {
      notebook, closed: true, witness: 'arthur', busy: false, onOpenBoard: noop, onRequestRewind: noop,
    }));
    expect(comparison).toContain('Recorded door placements');
    expect(comparison).toContain('The case is closed');
    expect(comparison).not.toContain('Start second pass for Arthur');
    const cast = renderToStaticMarkup(createElement(CastView, {
      notebook, closed: true, selectedCast: 'arthur', renderMode: 'static', onSelectCast: noop,
      onEnable3D: noop, onOpenWitness: noop, onOpenExhibit: noop,
    }));
    expect(cast).toContain('Review testimony');
    expect(cast).not.toContain('Interview available');
    const timeline = renderToStaticMarkup(createElement(TimelineView, {
      notebook, closed: true, onOpenLeads: noop, onOpenEvidence: noop,
    }));
    expect(timeline).toContain('No timestamped records were collected before filing.');
    expect(timeline).not.toContain('Check leads');
  });
});
