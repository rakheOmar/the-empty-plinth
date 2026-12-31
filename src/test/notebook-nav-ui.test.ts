import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Workbench } from '@/components/Workbench';
import { NAV_ITEMS } from '@/lib/constants';

const noop = () => {};

describe('notebook view rail', () => {
  it('keeps each route accessible with compact navigation and an all-views disclosure', () => {
    const html = renderToStaticMarkup(createElement(TooltipProvider, null, createElement(Workbench, {
      route: 'witness', layout: 'open', meta: '', toast: null,
      panelRef: { current: null }, workbenchRef: { current: null },
      onNavigate: noop, onCollapse: noop, onReopen: noop, onToggleSheet: noop, onDismissToast: noop,
      children: 'Witness interview',
    })));
    for (const item of NAV_ITEMS) {
      expect(html).toContain(`data-nav="${item.id}"`);
      expect(html).toContain(`aria-label="${item.label}"`);
    }
    expect(html).toMatch(/data-nav="witness"[^>]*aria-current="page"/);
    expect(html).toContain('aria-label="Show all views"');
    expect(html).toContain('id="notebook-views"');
    for (const direction of ['left', 'right']) {
      expect(html).toContain(`aria-label="Scroll views ${direction}" aria-controls="notebook-views"`);
    }
    expect(html).toContain('id="views-overflow-hint"');
    expect(html).not.toContain('data-more-before');
    expect(html).not.toContain('data-more-after');
  });
});
