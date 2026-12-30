import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { InterviewView } from '@/components/InterviewView';
import { LeadsView } from '@/components/LeadsView';
import { TooltipProvider } from '@/components/ui/tooltip';
import { createBloodEngine } from '@/lib/blood-engine';
import { getWitnessReferrals } from '@/lib/witness-referrals';
import { resolveLeadStatus } from '@/lib/lead-gates';
import type { Notebook, WitnessId } from '@/types/game';

const noop = () => {};
async function realCase() {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return createBloodEngine();
}
function renderInterview(notebook: Notebook, witness: WitnessId, closed = false, busy = false) {
  return renderToStaticMarkup(createElement(TooltipProvider, null, createElement(InterviewView, {
    notebook, witness, busy, closed, interviewBusy: false, canRetry: false, onFollowReferral: noop,
    onOpenLeads: noop, onSelectWitness: noop, onPrepareQuestion: noop, onRequestAccept: noop, onRequestDecline: noop, onRetry: noop,
  })));
}
function renderLeads(notebook: Notebook, onSearch: (leadId: string) => void) {
  return renderToStaticMarkup(createElement(LeadsView, {
    notebook, busy: false, closed: false, lastDiscovery: null, onSearch, onGateMistake: noop,
    onDismissDiscovery: noop, onOpenEvidence: noop, onAttachAndInterview: noop,
  }));
}

describe('witness referrals come from actual testimony, grants and still-open authenticated leads', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reveals the early Sato referral only after an actual authorized Blood grant and links the exact open row without searching', async () => {
    const engine = await realCase();
    const question = 'Who keeps the official custody paperwork for the opening?';
    const before = engine.getNotebook('sato', null);
    expect(getWitnessReferrals(before, 'sato')).toEqual([]);
    expect(renderInterview(before, 'sato')).not.toContain('Follow referral');
    const command = { op: 'commit', mode: 'ask', id: 'sato', stance: 'cite-policy', cards: ['program'], question };
    engine.commit({ ...command, choice: 'statement', answer: 'The program is approved.' });
    expect(getWitnessReferrals(engine.getNotebook('sato', null), 'sato')).toEqual([]);
    engine.commit({ ...command, choice: 'custody-referral', answer: 'The clerk handles the ceremony packet.' });

    const notebook = engine.getNotebook('sato', null);
    expect(notebook.tips).toContain('ask-clerk');
    expect(notebook.cards.map(card => card.id)).not.toContain('bulletin');
    expect(notebook.cards.map(card => card.id)).not.toContain('transfer');
    const referral = getWitnessReferrals(notebook, 'sato');
    expect(referral).toEqual([{ leadId: 'clerk', title: 'Request the clerk’s single-item custody copy.', turnIndex: 1 }]);
    expect(resolveLeadStatus('clerk', notebook)).toEqual({ gate: null, bypassLabel: 'Tip from Sato' });
    const rendered = renderInterview(notebook, 'sato');
    expect(rendered).toContain('Follow referral');
    expect(rendered).toContain(referral[0].title);
    expect(rendered.indexOf('Follow referral')).toBeGreaterThan(rendered.indexOf('Record entry 2, pass 1'));
    expect(rendered.match(/Follow referral/g)).toHaveLength(1);
    expect(renderInterview(notebook, 'arthur')).not.toContain('Follow referral');
    expect(renderInterview(notebook, 'sato', true)).not.toContain('Follow referral');
    expect(renderInterview(notebook, 'sato', false, true)).toMatch(/<button(?=[^>]*interview-referral)(?=[^>]*disabled="")[^>]*>/);

    const search = vi.fn();
    const leadView = renderLeads(notebook, search);
    expect(leadView).toContain('id="lead-clerk"');
    expect(leadView).toContain('Tip from Sato');
    expect(search).not.toHaveBeenCalled();
    expect(engine.getState().evidence).not.toContain('handoff');

    engine.search('clerk');
    expect(engine.getState().evidence).toContain('handoff');
    const collected = engine.getNotebook('sato', null);
    expect(getWitnessReferrals(collected, 'sato')).toEqual([]);
    expect(renderInterview(collected, 'sato')).not.toContain('Follow referral');
  });

  it('uses the same actual referral mechanism for Arthur and the June-independent runner lead', async () => {
    const engine = await realCase();
    engine.search('security');
    engine.search('panel');
    engine.search('alley');
    engine.commit({ op: 'commit', mode: 'question', id: 'arthur', stance: 'reassure', cards: ['panel', 'alley'], choice: 'ask-apprentice' });
    engine.commit({ op: 'commit', mode: 'question', id: 'arthur', stance: 'reassure', cards: ['alley'], choice: 'trace-carton' });
    const arthur = engine.getNotebook('arthur', null);
    expect(getWitnessReferrals(arthur, 'arthur')).toEqual(expect.arrayContaining([
      expect.objectContaining({ leadId: 'coat-rack', turnIndex: 1 }),
      expect.objectContaining({ leadId: 'roster', turnIndex: 0 }),
    ]));
    expect(getWitnessReferrals(arthur, 'june')).toEqual([]);
    engine.search('roster');
    engine.commit({ op: 'commit', mode: 'question', id: 'june', stance: 'press', cards: ['panel', 'alley'], choice: 'point-to-runner' });
    const june = engine.getNotebook('june', null);
    const juneReferrals = getWitnessReferrals(june, 'june');
    expect(june.leads.map(lead => lead.id)).toEqual(expect.arrayContaining(['runner', 'runner-tip']));
    expect(juneReferrals).toEqual([expect.objectContaining({ leadId: 'runner-tip', turnIndex: 0 })]);
    expect(juneReferrals.every(referral => june.leads.some(lead => lead.id === referral.leadId))).toBe(true);
    expect(getWitnessReferrals(june, 'arthur').some(referral => referral.leadId === 'roster')).toBe(false);
  });

  it('requires exact matching actual witness turn, grant, open lead, unlocked state and unfiled case', async () => {
    const engine = await realCase();
    engine.commit({ op: 'commit', mode: 'ask', id: 'sato', stance: 'cite-policy', cards: ['program'],
      question: 'Who keeps the official custody paperwork?', choice: 'custody-referral' });
    const notebook = engine.getNotebook('sato', null);
    expect(getWitnessReferrals(notebook, 'sato')).toHaveLength(1);
    const turn = notebook.transcript.sato[0];
    for (const invalid of [
      { ...notebook, filed: true },
      { ...notebook, leads: notebook.leads.filter(lead => lead.id !== 'clerk') },
      { ...notebook, tips: [] },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, available: false } : w) },
      { ...notebook, transcript: { ...notebook.transcript, sato: [] } },
      { ...notebook, transcript: { ...notebook.transcript, sato: [{ ...turn, option: 'statement' }] } },
      { ...notebook, transcript: { ...notebook.transcript, sato: [{ ...turn, witness: 'arthur' as const }] } },
    ]) {
      expect(getWitnessReferrals(invalid, 'sato')).toEqual([]);
    }
    const repeated = { ...notebook, transcript: { ...notebook.transcript, sato: [turn, { ...turn, pass: 2 }] } };
    expect(getWitnessReferrals(repeated, 'sato')).toEqual([expect.objectContaining({ leadId: 'clerk', turnIndex: 1 })]);
  });
});
