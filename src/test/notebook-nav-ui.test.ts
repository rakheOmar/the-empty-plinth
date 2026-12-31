import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Workbench } from '@/components/Workbench';
import { NAV_ITEMS } from '@/lib/constants';

const noop = () => {};

describe('notebook view grid', () => {
  it('renders all nine views permanently in the grid with shortcuts and no layout toggle', () => {
    const html = renderToStaticMarkup(createElement(TooltipProvider, null, createElement(Workbench, {
      route: 'witness', layout: 'open', meta: '', toast: null,
      panelRef: { current: null }, workbenchRef: { current: null },
      onNavigate: noop, onCollapse: noop, onReopen: noop, onToggleSheet: noop, onDismissToast: noop,
      children: 'Witness interview',
    })));
    for (const item of NAV_ITEMS) {
      expect(html).toContain(`data-nav="${item.id}"`);
      expect(html).toContain(`>${item.label}</span>`);
      expect(html).toContain(`<kbd aria-hidden="true">${item.key}</kbd>`);
    }
    expect(html).toMatch(/data-nav="witness"[^>]*aria-current="page"/);
    expect(html).toContain('id="notebook-views"');
    expect(html).not.toContain('Show all views');
    expect(html).not.toContain('Scroll views left');
    expect(html).not.toContain('Scroll views right');
    expect(html).not.toContain('views-overflow-hint');
  });
});
