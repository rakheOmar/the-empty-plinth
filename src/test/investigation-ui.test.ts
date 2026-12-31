import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BoardView, ChallengeResultNotice, type BoardViewProps } from '@/components/BoardView';
import { LeadsView, type LeadsViewProps } from '@/components/LeadsView';
import { EvidenceView, type EvidenceViewProps } from '@/components/EvidenceView';
import { TimelineView } from '@/components/TimelineView';
import { sampleNotebook } from './notebook-fixture';

function renderBoard(overrides: Partial<BoardViewProps> = {}) {
  return renderToStaticMarkup(createElement(BoardView, {
    notebook: sampleNotebook(), draftBoard: {}, confrontSlot: '1844-operator',
    pinned: [], busy: false, onTogglePin: vi.fn(), onOpenLeads: vi.fn(), onChangeSlot: vi.fn(),
    onChangeConfrontSlot: vi.fn(), onConfront: vi.fn(), onAskArthurReconstruct: vi.fn(),
    onSubmitBoard: vi.fn(), onRequestRewind: vi.fn(), ...overrides,
  }));
}

function renderLeads(overrides: Partial<LeadsViewProps> = {}) {
  return renderToStaticMarkup(createElement(LeadsView, {
    notebook: sampleNotebook(), lastDiscovery: null, busy: false, onSearch: vi.fn(), onGateMistake: vi.fn(),
    onDismissDiscovery: vi.fn(), onOpenEvidence: vi.fn(), onAttachAndInterview: vi.fn(), ...overrides,
  }));
}

describe('investigation affordances', () => {
  it('identifies every half-minute board control by the exact timestamp', () => {
    const sketch = renderBoard();
    for (const subject of ['Arthur', 'Carton', 'Operator']) {
      expect(sketch).toMatch(new RegExp(`<button[^>]*aria-label="18:44:30 · ${subject}"[^>]*>`));
    }
    const notebook = sampleNotebook();
    notebook.board = { '1844-arthur': 'alley', '1844-carton': 'tailgate', '1844-operator': 'Arthur' };
    const account = renderBoard({ notebook });
    expect(account).toContain('aria-label="Challenge 18:44:30 · Arthur: Alley"');
    expect(account).toContain('aria-label="Challenge 18:44:30 · Carton: Tailgate"');
    expect(account).toContain('aria-label="Challenge 18:44:30 · Operator: Arthur"');
    expect(account).toMatch(/<button[^>]*aria-label="Challenge slot"[^>]*>.*?18:44:30 · Operator.*?<\/button>/s);
  });

  it('identifies the manual board as a sketch and disables empty/impossible submissions', () => {
    const blank = renderBoard();
    expect(blank).toContain('Investigator sketch');
    expect(blank).toContain('Operator = whoever held the interior override');
    expect(blank).toContain('Set at least one position');
    expect(blank).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Save sketch<\/button>/s);
    const invalid = renderBoard({ draftBoard: { '1844-arthur': 'alley', '1844-operator': 'Arthur' } });
    expect(invalid).toContain('cannot hold the panel and be elsewhere');
    expect(invalid).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Save sketch<\/button>/s);
    const partial = renderBoard({ draftBoard: { '1844-operator': 'another person' } });
    expect(partial).toContain('Your sketch is not testimony or proof');
    expect(partial).not.toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Save sketch<\/button>/s);
  });

  it('allows local sketch edits while an interview is pending but keeps engine actions disabled', () => {
    const disabled = (html: string, label: string) => {
      const tag = (html.match(/<button[^>]*>/g) ?? []).find(tag => tag.includes('aria-label="' + label + '"'));
      expect(tag).toBeDefined();
      return tag!.includes('disabled=""');
    };
    const pending = { busy: true, canEditSketchWhileInterviewing: true, draftBoard: { '1844-operator': 'another person' } } as const;
    const edit = renderBoard(pending);
    expect(disabled(edit, '18:42:00 · Arthur')).toBe(false);
    expect(disabled(renderBoard({ ...pending, canEditSketchWhileInterviewing: false }), '18:42:00 · Arthur')).toBe(true);
    expect(edit).toContain('Witness answering; edit sketch, save after reply.');
    expect(edit).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Save sketch<\/button>/s);
    expect(edit).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Ask Arthur<\/button>/s);
    const notebook = sampleNotebook();
    notebook.board = { '1844-operator': 'Arthur' };
    notebook.cards.push({ id: 'alley', title: 'Exterior footage', text: 'Outside', facts: [] }, { id: 'panel', title: 'Panel footage', text: 'Cuff', facts: [] });
    const account = renderBoard({ ...pending, notebook, pinned: ['alley', 'panel'] });
    expect(disabled(account, 'Detach Exterior footage')).toBe(true);
    expect(disabled(account, 'Detach Panel footage')).toBe(true);
    expect(account).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Confront Arthur<\/button>/s);
    expect(account).not.toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Investigator sketch<\/button>/s);
  });

  it('never treats saved investigator sketches as a witness account, even after filing', () => {
    const notebook = sampleNotebook();
    notebook.investigatorSketch = { '1844-arthur': 'desk' };
    const sketch = renderBoard({ notebook, draftBoard: notebook.investigatorSketch });
    expect(sketch).toContain('Saved investigator sketch');
    expect(sketch).toContain('Ask Arthur');
    expect(sketch).not.toContain('Confront Arthur');
    expect(sketch).not.toContain('Second pass');
    const modified = renderBoard({ notebook, draftBoard: { '1844-arthur': 'alley' } });
    expect(modified).not.toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Save sketch<\/button>/s);
    const closed = renderBoard({ notebook, closed: true, draftBoard: { '1844-arthur': 'alley' } });
    expect(closed).toContain('Saved investigator sketch · Read only');
    expect(closed).toContain('Desk');
    expect(closed).not.toContain('Alley');
    expect(closed).not.toContain('Ask Arthur');
    expect(closed).not.toContain('Save sketch');
    notebook.board = { '1844-arthur': 'alley' };
    notebook.hasReconstruction = true;
    const real = renderBoard({ notebook, draftBoard: notebook.investigatorSketch });
    expect(real).toContain('On record (not verified)');
    expect(real).toContain('Confront Arthur');
    const sideBySide = renderBoard({ notebook, draftBoard: notebook.investigatorSketch, boardView: 'sketch' });
    expect(sideBySide).toContain('Review Arthur’s account');
    expect(sideBySide).not.toContain('Confront Arthur');
    expect(sideBySide).not.toContain('Ask Arthur');
  });

  it('allows collecting relevant proof without leaving the Board and requires both feeds to confront', () => {
    const notebook = sampleNotebook();
    notebook.board = { '1844-operator': 'Arthur' };
    notebook.cards.push(
      { id: 'alley', title: 'Exterior footage', text: 'Outside', facts: [] },
      { id: 'panel', title: 'Panel footage', text: 'Cuff', facts: [] },
    );
    const one = renderBoard({ notebook, pinned: ['alley'] });
    expect(one).toContain('On record (not verified)');
    expect(one).toContain('aria-label="Detach Exterior footage"');
    expect(one).toContain('aria-label="Attach Panel footage"');
    expect(one).toContain('1/2 attached');
    expect(one).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Confront Arthur<\/button>/s);
    const both = renderBoard({ notebook, pinned: ['alley', 'panel'] });
    expect(both).toContain('The attached records support a challenge');
    expect(both).not.toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Confront Arthur<\/button>/s);
  });

  it('names each lead action with its displayed title without exposing a hidden raw title', () => {
    const notebook = sampleNotebook();
    notebook.leads.push(
      { id: 'maintenance', title: 'Check maintenance records' },
      { id: 'press', title: 'Check the press list' },
      { id: 'panel', title: 'Test the recessed hold-to-mute switch.' },
      { id: 'annex', title: 'Compare the candidate crates in the Annex and basement.' },
      { id: 'crate-11', title: 'Private fixture title' },
    );
    const html = renderLeads({ notebook });
    const searchActions = html.match(/<button[^>]*data-action="search"[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(searchActions).toHaveLength(5);
    expect(searchActions.map(action => action.match(/aria-label="([^"]+)"/)?.[1])).toEqual([
      'Search: Check door records',
      'Search: Test the recessed hold-to-mute switch.',
      'Search: Check maintenance records',
      'Search: Compare the candidate crates in the Annex and basement.',
      'Search: Check the press list',
    ]);
    for (const action of searchActions) expect(action).toMatch(/Search<\/button>$/);
    expect(html).toMatch(/<button(?=[^>]*data-action="verify")(?=[^>]*aria-label="Verify: Inspect the matching Annex crate\.")(?=[^>]*aria-expanded="false")[^>]*>Verify<\/button>/);
    expect(html).not.toContain('Private fixture title');
    const busy = renderLeads({ notebook, busy: true });
    expect(busy).toMatch(/<button(?=[^>]*data-action="search")(?=[^>]*aria-label="Search: Check door records")(?=[^>]*disabled="")[^>]*>/);
    expect(busy).toMatch(/<button(?=[^>]*data-action="search")(?=[^>]*aria-label="Search: Test the recessed hold-to-mute switch\.")(?=[^>]*disabled="")[^>]*>/);
    expect(busy).toMatch(/<button(?=[^>]*data-action="search")(?=[^>]*aria-label="Search: Compare the candidate crates in the Annex and basement\.")(?=[^>]*disabled="")[^>]*>/);
    expect(busy).toMatch(/<button(?=[^>]*data-action="verify")(?=[^>]*aria-label="Verify: Inspect the matching Annex crate\.")(?=[^>]*disabled="")[^>]*>/);
  });

  it('allows only local lead preparation during a live interview and blocks discovery attachments while busy', () => {
    const notebook=sampleNotebook();
    notebook.leads.push({id:'clerk',title:'Clerk record'},{id:'maintenance',title:'Check maintenance records'});
    notebook.cards.push({id:'transfer',title:'Maintenance carbon #47',text:'Transfer',facts:[]});
    const discovery={leadId:'maintenance',cards:[notebook.cards.at(-1)!]};
    const ready=renderLeads({notebook,busy:true,canPrepareWhileInterviewing:true,lastDiscovery:discovery});
    expect(ready).toContain('Witness answering. Review collected records now');
    const verify=ready.match(/<button(?=[^>]*data-action="verify")(?=[^>]*aria-label="Verify: Request the clerk’s single-item custody copy\.")[^>]*>/)?.[0];
    expect(verify).toBeDefined();
    expect(verify).not.toContain('disabled=""');
    expect(ready).toMatch(/<button(?=[^>]*data-action="search")(?=[^>]*disabled="")[^>]*>/);
    expect(ready).toMatch(/<button[^>]+disabled=""[^>]*>Add exhibits &amp; ask<\/button>/);
    const regularBusy=renderLeads({notebook,busy:true,lastDiscovery:discovery});
    expect(regularBusy).not.toContain('Witness answering. Review collected records now');
    expect(regularBusy).toMatch(/<button(?=[^>]*data-action="verify")(?=[^>]*disabled="")[^>]*>/);
  });

  it('points to the actual search control before the first discovery', () => {
    const notebook = sampleNotebook();
    const before = renderLeads({ notebook });
    expect(before).toContain('Start with <strong>Side door</strong>');
    expect(before).toMatch(/<button(?=[^>]*id="search-first-lead")(?=[^>]*aria-describedby="first-search-hint")(?=[^>]*data-action="search")[^>]*>/);

    notebook.cards.push({ id: 'transfer', title: 'Maintenance carbon', text: 'Collected record', facts: [] });
    const after = renderLeads({ notebook });
    expect(after).not.toContain('search-first-lead');
    expect(after).toContain('Completed searches are filed in Evidence.');
  });

  it('opens a single found record immediately but collapses multi-record discoveries', () => {
    const card = { id: 'door', title: 'West door and annunciator log', text: 'Collected record', facts: [] };
    const html = renderLeads({ lastDiscovery: { leadId: 'security', cards: [card] } });
    expect(html).toContain('1 new exhibit');
    expect(html).toContain('West door and annunciator log');
    expect(html).toContain('Open in Evidence');
    expect(html).toContain('Add exhibits &amp; ask');
    expect(html).toContain('Adds these exhibits to your existing attachments. Your question is kept; nothing is sent yet.');
    expect(html).toContain('aria-label="Dismiss found exhibit"');
    expect(html).toContain('<details class="discovery-details" open="">');
    expect(html).toContain('Collected record');
    expect(html).toContain('Completed searches are filed in Evidence.');
    const multi = renderLeads({ lastDiscovery: { leadId: 'security', cards: [card, { ...card, id: 'duty', title: 'Duty sheet' }, { ...card, id: 'overnight', title: 'Alarm and morning roster' }] } });
    expect(multi).toContain('Read the records below. A <strong>Limit of proof</strong> note tells you what a record can’t establish.');
    expect(multi).toContain('<details class="discovery-details">');
    expect(multi).toContain('Review all 3 records');
    const links=multi.split('<details class="discovery-details">')[0];
    for (const title of [card.title,'Duty sheet','Alarm and morning roster']) {
      expect(links).toContain(`aria-label="Open exhibit: ${title}"`);
      expect(multi.split(`aria-label="Open exhibit: ${title}"`)).toHaveLength(2);
    }
    expect(multi).not.toContain('Open in Evidence');
    expect(multi).toContain('Add exhibits &amp; ask');
    expect(multi).toContain('Collected record');
  });
});

function renderEvidence(overrides: Partial<EvidenceViewProps> = {}) {
  return renderToStaticMarkup(createElement(EvidenceView, {
    notebook: sampleNotebook(), selectedCard: 'accession', pinned: [], busy: false,
    onTogglePin: vi.fn(), witness: 'arthur', onPrepareQuestion: vi.fn(), onPreparePair: vi.fn(), onSelectCard: vi.fn(), onViewCast: vi.fn(),
    ...overrides,
  }));
}

describe('evidence-to-action shortcuts', () => {
  it('attaches only the displayed collected exhibit and exposes a direct interview action', () => {
    const notebook = sampleNotebook();
    notebook.cards.push({ id: 'door', title: 'West door log', text: 'West door record', facts: [] });
    const html = renderEvidence({ notebook, selectedCard: 'door' });
    expect(html).toContain('aria-label="Attach exhibit: West door log"');
    expect(html).toContain('aria-label="Start question about this exhibit: West door log"');
    expect(html).toContain('Starts a draft for Arthur Bell with only this exhibit, replacing your current question and attachments.');
    const sato = renderEvidence({ notebook, selectedCard: 'door', witness: 'sato' });
    expect(sato).toContain('Starts a draft for Mina Sato with only this exhibit');
    const unavailable = renderEvidence({ notebook, selectedCard: 'door', witness: 'june' });
    expect(unavailable).toContain('Select an available witness in Interview to prepare a question.');
    expect(unavailable).toMatch(/<button(?=[^>]*aria-label="Start question about this exhibit: West door log")(?=[^>]*disabled="")[^>]*>/);
    expect(html).not.toContain('aria-label="Attach exhibit: Accession card"');
    expect(html).toContain('West door record');
    expect(html).toContain('Limit of proof');
    const attached = renderEvidence({ notebook, selectedCard: 'door', pinned: ['door'] });
    expect(attached).toContain('aria-label="Remove attached exhibit: West door log"');
    expect(attached).toContain('data-attached="true"');
    const fallback = renderEvidence({ notebook, selectedCard: 'missing', pinned: ['accession'] });
    expect(fallback).toContain('aria-label="Remove attached exhibit: Accession card"');
    expect(fallback).not.toContain('aria-label="Attach exhibit: missing"');
  });

  it('disables busy mutations and removes shortcuts in the filed read-only notebook', () => {
    const busy = renderEvidence({ busy: true });
    expect(busy).toMatch(/aria-label="Attach exhibit: Accession card"[^>]+disabled=""/);
    expect(busy).toMatch(/aria-label="Start question about this exhibit: Accession card"[^>]+disabled=""/);
    const notebook = sampleNotebook();
    notebook.filed = true;
    const closed = renderEvidence({ notebook, pinned: ['accession'] });
    expect(closed).not.toContain('exhibit-action-strip');
    expect(closed).not.toContain('Start question about this');
    expect(closed).toContain('Browse exhibit register');
    expect(closed).toContain('Next exhibit');
    expect(closed).toContain('TC-1976');
  });

  it('keeps a protected signed correction in the private record rather than offering a generic interview attachment', () => {
    const notebook = sampleNotebook();
    notebook.protected = true;
    notebook.cards.push({ id: 'correction', title: 'Confidential signed correction', text: 'Private correction', facts: [] });
    const html = renderEvidence({ notebook, selectedCard: 'correction' });
    expect(html).toContain('Private correction');
    expect(html).toContain('Private personnel record');
    expect(html).not.toContain('exhibit-action-strip');
  });

  it('opens collected timestamped exhibits even after filing and keeps their caveats visible', () => {
    const notebook = sampleNotebook();
    notebook.filed = true;
    notebook.cards.push({ id: 'door', title: 'West door log', text: 'West door record', facts: [] });
    notebook.timeline = [
      { id: 'door', time: '18:42–18:46', title: 'West door log', text: 'West door record', caveat: 'Badge is not a bearer identification.' },
      { id: 'uncollected', time: 'unknown', title: 'Orphaned entry', text: 'An entry', caveat: '' },
    ];
    const html = renderToStaticMarkup(createElement(TimelineView, {
      notebook, onOpenLeads: vi.fn(), onOpenEvidence: vi.fn(),
    }));
    expect(html).toContain('aria-label="Open exhibit: West door log"');
    expect(html).not.toContain('aria-label="Open exhibit: Orphaned entry"');
    expect(html).toContain('Badge is not a bearer identification.');
    expect(html).not.toContain('Check leads');
  });
});

describe('recorded challenge result', () => {
  it('announces the exact revision and actionable next slot instead of a misleading no-contradiction message', () => {
    const html = renderToStaticMarkup(createElement(ChallengeResultNotice, {
      outcome: { kind: 'revised', slot: '1844-operator', pass: 1, turnCount: 2,
        before: 'inactive', after: 'another person', otherChanges: ['1846-operator'] },
      nextChallenge: '1844-carton', onSelectNext: vi.fn(),
    }));
    expect(html).toContain('Placement revised');
    expect(html).toContain('18:44:30 · Operator');
    expect(html).toContain('Inactive');
    expect(html).toContain('Another person');
    expect(html).toContain('18:46:00 · Operator');
    expect(html).toContain('Next challenge: 18:44:30 · Carton');
    expect(html).not.toContain('verified');
    expect(html).not.toContain('do not establish a contradiction');
  });

  it('honestly distinguishes withdrawal, recorded unchanged response, and unrecorded failure', () => {
    const outcome = { slot: '1844-operator' as const, pass: 1, turnCount: 2,
      before: 'inactive', after: 'unknown', otherChanges: [] };
    expect(renderToStaticMarkup(createElement(ChallengeResultNotice, {
      outcome: { ...outcome, kind: 'withdrawn' }, onSelectNext: vi.fn(),
    }))).toContain('Placement withdrawn');
    expect(renderToStaticMarkup(createElement(ChallengeResultNotice, {
      outcome: { ...outcome, kind: 'unchanged', after: 'inactive' }, onSelectNext: vi.fn(),
    }))).toContain('A response was recorded, but this position did not change.');
    expect(renderToStaticMarkup(createElement(ChallengeResultNotice, {
      outcome: { ...outcome, kind: 'not-recorded', after: 'inactive' }, onSelectNext: vi.fn(),
    }))).toContain('No new challenge response was recorded.');
  });
});
