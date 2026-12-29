import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BoardView, type BoardViewProps } from '@/components/BoardView';
import { LeadsView, type LeadsViewProps } from '@/components/LeadsView';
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
  it('identifies the manual board as a sketch and disables empty/impossible submissions', () => {
    const blank = renderBoard();
    expect(blank).toContain('Investigator sketch');
    expect(blank).toContain('Operator = whoever held the interior override');
    expect(blank).toContain('Set at least one position');
    expect(blank).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Record sketch<\/button>/s);
    const invalid = renderBoard({ draftBoard: { '1844-arthur': 'alley', '1844-operator': 'Arthur' } });
    expect(invalid).toContain('cannot hold the panel and be elsewhere');
    expect(invalid).toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Record sketch<\/button>/s);
    const partial = renderBoard({ draftBoard: { '1844-operator': 'another person' } });
    expect(partial).toContain('Your sketch is not testimony or proof');
    expect(partial).not.toMatch(/<button[^>]+disabled=""[^>]*>(?:(?!<\/button>).)*Record sketch<\/button>/s);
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

  it('keeps discovery visible but leaves new record detail collapsed until the player expands it', () => {
    const card = { id: 'door', title: 'West door and annunciator log', text: 'Collected record', facts: [] };
    const html = renderLeads({ lastDiscovery: { leadId: 'security', cards: [card] } });
    expect(html).toContain('1 new exhibit');
    expect(html).toContain('West door and annunciator log');
    expect(html).toContain('Open in Evidence');
    expect(html).toContain('Attach &amp; ask');
    expect(html).toContain('aria-label="Dismiss found exhibit"');
    expect(html).toContain('<details class="discovery-details">');
    expect(html).toContain('Completed searches are filed in Evidence.');
  });
});
