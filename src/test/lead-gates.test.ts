import { describe, expect, it } from 'vitest';
import {
  collectedGateSources,
  LEAD_GATES,
  getLeadDisplayTitle,
  resolveLeadStatus,
} from '@/lib/lead-gates';
import type { Notebook } from '@/types/game';

function notebookWith(overrides: Partial<Notebook> = {}): Notebook {
  return {
    title: 'The Empty Plinth',
    opening: '',
    leads: [],
    cards: [],
    witnesses: [],
    board: {},
    slotOptions: {} as Notebook['slotOptions'],
    passes: [],
    transcript: { arthur: [], june: [], sato: [] },
    timeline: [],
    findings: [],
    pass: 1,
    canRewind: false,
    hasReconstruction: false,
    offered: false,
    protected: false,
    signed: [],
    tips: [],
    filed: false,
    report: null,
    ...overrides,
  };
}

describe('lead-gates', () => {
  it('requires checking carton identity limits rather than recalling packaging markings', () => {
    const card = (id: string) => ({ id, title: id, text: 'Collected record', facts: [] });
    const gate = LEAD_GATES['coat-rack'];
    expect(gate.sourceIds).toEqual(['accession', 'alley']);
    for (const id of gate.sourceIds) {
      expect(gate.validate('yellow-tape', notebookWith({ cards: [card(id)] }))).toBe(false);
    }
    const both = notebookWith({ cards: gate.sourceIds.map(card) });
    expect(gate.validate('yellow-tape', both)).toBe(true);
    expect(gate.validate('red-tag', both)).toBe(false);
    expect(gate.validate('tc-1976', both)).toBe(false);
    expect(gate.options.map(option => option.label).join(' ')).not.toMatch(/coffee urn|M-418|4\.1 kg|Annex/);
    expect(resolveLeadStatus('coat-rack', notebookWith({ tips: ['ask-tom'] }))).toEqual({ gate: null, bypassLabel: 'Tip from Arthur' });
  });

  it('requires comparing the approved program and disputed bulletin rather than recalling a reel ID', () => {
    const card=(id:string)=>({id,title:id,text:'Collected record',facts:[]});
    const gate=LEAD_GATES.archive;
    expect(gate.sourceIds).toEqual(['program','bulletin']);
    expect(gate.options.every(option=>option.label.includes('R-1976-04'))).toBe(true);
    expect(gate.validate('reyes',notebookWith({cards:[card('program')]}))).toBe(false);
    expect(gate.validate('reyes',notebookWith({cards:[card('bulletin')]}))).toBe(false);
    const both=notebookWith({cards:[card('program'),card('bulletin')]});
    expect(gate.validate('reyes',both)).toBe(true);
    expect(gate.validate('receipt',both)).toBe(false);
    expect(gate.validate('tie',both)).toBe(false);
  });

  it('clarifies the custody-copy request without changing either documentary path', () => {
    const card=(id:string)=>({id,title:id,text:'Collected record',facts:[]});
    const gate=LEAD_GATES.clerk;
    expect(gate.prompt).toContain('reason to check who had custody');
    expect(gate.sourceIds).toEqual(['transfer','bulletin']);
    expect(gate.validate('transfer',notebookWith({cards:[card('transfer')]}))).toBe(true);
    expect(gate.validate('bulletin',notebookWith({cards:[card('bulletin')]}))).toBe(true);
    const both=notebookWith({cards:[card('transfer'),card('bulletin'),card('accession')]});
    expect(gate.validate('transfer',both)).toBe(true);
    expect(gate.validate('bulletin',both)).toBe(true);
    expect(gate.validate('accession',both)).toBe(false);
    const neither=notebookWith({cards:[card('accession')]});
    expect(gate.validate('transfer',neither)).toBe(false);
    expect(gate.validate('bulletin',neither)).toBe(false);
  });

  it('hides spoiler labels on key leads', () => {
    expect(getLeadDisplayTitle({ id: 'crate-11', title: 'Inspect tie S-441' })).not.toMatch(/S-441|11/);
    expect(getLeadDisplayTitle({ id: 'security', title: 'Check door records' })).toBe(
      'Check door records',
    );
  });

  it('requires matching deduction answers and rejects wrong ones', () => {
    const nb = notebookWith({
      cards: ['door', 'accession', 'transfer', 'crates'].map(id => ({ id, title: id, text: 'Collected source', facts: [] })),
    });

    expect(LEAD_GATES['crate-11'].validate('crate-11', nb)).toBe(true);
    expect(LEAD_GATES['crate-11'].validate('crate-14', nb)).toBe(false);
    expect(LEAD_GATES['crate-11'].validate('crate-19', nb)).toBe(false);

    // Clerk requires holding the cited exhibit
    expect(LEAD_GATES.clerk.validate('transfer', nb)).toBe(true);
    expect(LEAD_GATES.clerk.validate('bulletin', nb)).toBe(false);
    expect(LEAD_GATES.clerk.validate('accession', nb)).toBe(false);
  });

  it('requires joint feed and key evidence without treating opportunity as identification', () => {
    const gate = LEAD_GATES.runner;
    expect(gate.sourceIds).toEqual(['apprentice-key', 'door', 'panel', 'alley']);
    const cards = gate.sourceIds.map(id => ({ id, title: id, text: 'Collected source', facts: [] }));
    const nb = notebookWith({ cards });
    expect(gate.options.filter(option => gate.validate(option.id, nb)).map(option => option.id)).toEqual(['1834']);
    expect(gate.options.find(option => option.id === '1834')?.label).toContain('the operator is not yet identified');
    for (const missing of ['apprentice-key', 'panel', 'alley']) {
      expect(gate.validate('1834', notebookWith({ cards: cards.filter(card => card.id !== missing) }))).toBe(false);
    }
    expect(resolveLeadStatus('runner', notebookWith({ tips: ['runner-tip'] }))).toEqual({ gate: null, bypassLabel: 'Tip from June' });
  });

  it('leaves the panel inspection and crate search to actual source-gated Blood lead availability', () => {
    const nb = notebookWith({
      cards: ['door', 'transfer'].map(id => ({ id, title: id, text: 'Collected source', facts: [] })),
    });
    for (const id of ['panel', 'annex']) {
      expect(LEAD_GATES[id]).toBeUndefined();
      expect(resolveLeadStatus(id, nb)).toEqual({ gate: null, bypassLabel: null });
    }
    expect(resolveLeadStatus('crate-11', nb).gate).not.toBeNull();
    expect(resolveLeadStatus('coat-rack', nb).gate).not.toBeNull();
  });

  it('cannot verify an answer by ID alone, and source review contains only collected exhibits', () => {
    const initial = notebookWith();
    for (const gate of Object.values(LEAD_GATES)) {
      expect(gate.options.every(option => !gate.validate(option.id, initial))).toBe(true);
      expect(collectedGateSources(gate, initial)).toEqual([]);
    }
    const nb = notebookWith({
      cards: [{ id: 'transfer', title: 'Maintenance carbon #47', text: '17:40 leak transfer', facts: [] }],
    });
    expect(LEAD_GATES['crate-11'].validate('crate-11', nb)).toBe(false);
    expect(collectedGateSources(LEAD_GATES['crate-11'], nb).map(card => card.id)).toEqual(['transfer']);
    expect(LEAD_GATES.clerk.validate('transfer', nb)).toBe(true);
    expect(LEAD_GATES.clerk.validate('bulletin', nb)).toBe(false);
  });

  it('varies the valid answer positions rather than rewarding always clicking the first option', () => {
    const nb = notebookWith({
      cards: [...new Set(Object.values(LEAD_GATES).flatMap(gate => gate.sourceIds))].map(id => ({ id, title: id, text: '', facts: [] })),
    });
    const firstOptionsCorrect = Object.values(LEAD_GATES).filter(gate => gate.validate(gate.options[0].id, nb)).length;
    expect(firstOptionsCorrect).toBe(2);
  });

  it('bypasses gates when unlocked via a Minico witness tip or handoff card', () => {
    const withTip = notebookWith({ tips: ['ask-tom', 'ask-clerk'] });
    expect(resolveLeadStatus('coat-rack', withTip)).toEqual({
      gate: null,
      bypassLabel: 'Tip from Arthur',
    });
    expect(resolveLeadStatus('clerk', withTip)).toEqual({
      gate: null,
      bypassLabel: 'Tip from Sato',
    });

    const withHandoff = notebookWith({
      cards: [{ id: 'handoff', title: 'Custody slip', text: 'Signed 07:42', facts: [] }],
    });
    expect(resolveLeadStatus('crate-11', withHandoff)).toEqual({
      gate: null,
      bypassLabel: null,
    });

    const noTip = notebookWith();
    expect(resolveLeadStatus('coat-rack', noTip).gate).not.toBeNull();
    expect(resolveLeadStatus('security', noTip)).toEqual({ gate: null, bypassLabel: null });
    expect(resolveLeadStatus('runner-tip', noTip)).toEqual({
      gate: null,
      bypassLabel: 'Tip from June',
    });
  });
});
