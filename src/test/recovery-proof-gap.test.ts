import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportView } from '@/components/ReportView';
import { createBloodEngine } from '@/lib/blood-engine';
import type { Notebook, Report } from '@/types/game';

const HINT = 'Location and security tie checked. Follow the leak to the work-order board in Leads for an independent record of the transfer.';

async function realCase() {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return createBloodEngine();
}

function renderReport(notebook: Notebook, archivedReport: Report | null = null, selectedFindings: string[] = []) {
  return renderToStaticMarkup(createElement(ReportView, {
    notebook, archivedReport, selectedFindings, onToggleFinding: vi.fn(),
  }));
}

describe('recovery after the custody shortcut', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('explains the remaining independent source after real inspection without awarding early recovery', async () => {
    const engine = await realCase();
    for (const lead of ['press', 'clerk', 'crate-11']) engine.search(lead);
    const snapshot = structuredClone(engine.getState());
    const notebook = engine.getNotebook('sato', null);
    expect(notebook.cards.map(card => card.id)).toContain('seal');
    expect(notebook.cards.map(card => card.id)).not.toContain('transfer');
    expect(notebook.leads).toContainEqual({ id: 'maintenance', title: 'Follow the leak to the work-order board.' });
    expect(engine.preview([]).available).toEqual(['custody']);
    expect(() => engine.file(['recovery'])).toThrow('The evidence does not establish recovery.');

    const html = renderReport(notebook);
    const row = html.match(/<li class="case-unavailable-row"[^>]*><span>Locate the capsule<\/span>.*?<\/li>/s)?.[0] ?? '';
    expect(row).toContain(HINT);
    expect(html).toMatch(/<details class="case-unavailable-findings"[^>]*\bopen=""/);
    const custodySelected = renderReport(notebook, null, ['custody']);
    expect(custodySelected).toContain(HINT);
    expect(custodySelected).toContain('1 of 1 selected');
    expect(custodySelected).not.toContain('id="finding-recovery"');
    expect(html).not.toContain('id="finding-recovery"');
    expect(html).not.toContain('Maintenance carbon #47');
    expect(html).not.toContain('June Bell');
    expect(html).not.toContain('Private addendum');
    expect(engine.getState()).toEqual(snapshot);

    const withoutOpenLead = { ...notebook, leads: notebook.leads.filter(lead => lead.id !== 'maintenance') };
    expect(renderReport(withoutOpenLead)).not.toContain(HINT);

    engine.search('maintenance');
    const recovered = engine.getNotebook('sato', null);
    expect(engine.preview([]).available).toEqual(['recovery', 'custody']);
    expect(renderReport(recovered)).not.toContain(HINT);
    expect(renderReport(recovered)).toContain('id="finding-recovery"');
    expect(engine.file(['recovery']).report.filed).toBe(true);
  });

  it('does not anticipate the inspection or disclose an unfiled finding after partial closure', async () => {
    const engine = await realCase();
    expect(renderReport(engine.getNotebook('sato', null))).not.toContain(HINT);
    for (const lead of ['press', 'clerk']) engine.search(lead);
    expect(renderReport(engine.getNotebook('sato', null))).not.toContain(HINT);
    engine.search('crate-11');
    const report = engine.file(['custody']).report;
    const filed = renderReport(engine.getNotebook('sato', report), report);
    expect(filed).toContain('Filed public report');
    expect(filed).not.toContain(HINT);
    expect(filed).not.toContain('Capsule recovery on record');
    expect(filed).not.toContain('id="finding-recovery"');
  });
});
