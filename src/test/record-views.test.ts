import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CompareView } from '@/components/CompareView';
import { focusFreshReportPreview, ReportActions, ReportView } from '@/components/ReportView';
import { TimelineView } from '@/components/TimelineView';
import { ALL_SLOT_IDS } from '@/lib/constants';
import { reportProofExhibits } from '@/lib/report-proof';
import { caseFile, openBloodWasm } from '@/lib/blood-engine';
import type { EngineState, Notebook, Report, TimelineItem } from '@/types/game';

function fixture(overrides: Partial<Notebook> = {}): Notebook {
  return {
    title: 'Case', opening: '', leads: [], cards: [],
    witnesses: [
      { id: 'arthur', title: 'Arthur Bell', available: true, modes: ['ask', 'reconstruct'], pass: 1, canRewind: false, signed: false },
      { id: 'june', title: 'June Bell', available: true, modes: ['ask'], pass: 1, canRewind: true, signed: false },
    ],
    board: {}, slotOptions: Object.fromEntries(ALL_SLOT_IDS.map((slot) => [slot, ['unknown']])) as Notebook['slotOptions'],
    passes: [], transcript: { arthur: [], june: [], sato: [] }, timeline: [], findings: [],
    pass: 1, canRewind: false, hasReconstruction: false, offered: false, protected: false, signed: [], tips: [], filed: false, report: null,
    ...overrides,
  };
}

const compare = (notebook: Notebook | null, witness: 'arthur' | 'june' = 'arthur') => renderToStaticMarkup(createElement(CompareView, {
  notebook, witness, busy: false, onOpenBoard: vi.fn(), onRequestRewind: vi.fn(),
}));

describe('record notebook views', () => {
  it('derives complete citing chains only from authored finding prerequisites and current public exhibits', () => {
    const cards=caseFile.cards.map(card=>({id:card.id,title:card.title,text:card.text,facts:[]}));
    const findings=caseFile.findings.map(f=>({id:f.id,title:f.text,available:true,blocked:false,status:f.proof,proof:f.proof}));
    const report: Report={headline:caseFile.findings.map(f=>`${f.id} [${f.proof}] — ${f.text}`)};
    const notebook=fixture({cards:cards.filter(c=>c.id!=='correction'),findings});
    const ids=(id:string,n=notebook,r=report)=>reportProofExhibits(n,r,id).map(c=>c.id);
    expect(ids('recovery')).toEqual(['transfer','seal']);
    expect(ids('door')).toEqual(['duty','door','panel','alley','urn']);
    expect(ids('public-june')).toEqual(['apprentice-key','panel','alley','runner']);
    expect(ids('custody')).toEqual(['handoff','bulletin']);
    expect(ids('motive')).toEqual(['handoff','bulletin','reyes-draft','donor-letter']);
    expect(ids('door',fixture({...notebook,cards:notebook.cards.filter(c=>c.id!=='panel')}))).toEqual([]);
    expect(ids('public-june',fixture({...notebook,cards:notebook.cards.filter(c=>c.id!=='runner')}))).toEqual([]);
    expect(ids('public-june',fixture({...notebook,cards,protected:true}))).toEqual([]);
    expect(ids('public-june',fixture({...notebook,cards}),{...report,private_note:'Private record'})).toEqual([]);
    expect(ids('motive',notebook,{headline:[report.headline![0]]})).toEqual([]);
    expect(reportProofExhibits(null,report,'recovery')).toEqual([]);
    expect(ids('unknown')).toEqual([]);
  });

  it('shows selected preview and filed citations, expands longer chains, and never cites private material', () => {
    const cards=caseFile.cards.map(card=>({id:card.id,title:card.title,text:card.text,facts:[]}));
    const findings=caseFile.findings.map(f=>({id:f.id,title:f.text,available:true,blocked:false,status:f.proof,proof:f.proof}));
    const notebook=fixture({cards,findings});
    const recovery=caseFile.findings.find(f=>f.id==='recovery')!, door=caseFile.findings.find(f=>f.id==='door')!;
    const report:Report={filed:false,headline:[`${recovery.id} [${recovery.proof}] — ${recovery.text}`,`${door.id} [${door.proof}] — ${door.text}`,'Signed admission: an existing admission.'],private_note:'Confidential record.'};
    const props={notebook,selectedFindings:['recovery','door'],archivedReport:null,onToggleFinding:vi.fn(),onOpenEvidence:vi.fn()};
    const preview=renderToStaticMarkup(createElement(ReportView,{...props,draftReport:{findings:['recovery','door'],report}}));
    expect(preview).toContain('Open supporting exhibit: Maintenance carbon #47');
    expect(preview).toContain('Open supporting exhibit: Crate #11 inspection');
    expect(preview).toContain('3 more supporting exhibits');
    expect(preview).toContain('Open supporting exhibit: Coat-rack carton and receipt');
    expect(preview).not.toContain('Open supporting exhibit: June');
    expect(preview).not.toContain('Open supporting exhibit: Conditional sponsorship letter');
    expect(preview.match(/Open supporting exhibit:/g)).toHaveLength(7);
    const filed=renderToStaticMarkup(createElement(ReportView,{...props,archivedReport:{...report,filed:true}}));
    expect(filed.match(/Open supporting exhibit:/g)).toHaveLength(7);
    const stale=renderToStaticMarkup(createElement(ReportView,{...props,selectedFindings:['recovery'],draftReport:{findings:['recovery','door'],report}}));
    expect(stale).not.toContain('Open supporting exhibit:');
    const failedProjection=renderToStaticMarkup(createElement(ReportView,{...props,notebook:null,archivedReport:{...report,filed:true}}));
    expect(failedProjection).not.toContain('Open supporting exhibit:');
    expect(failedProjection).toContain('Confidential record.');
  });

  it('reveals custody chronology only for an actually filed and publicly supported custody finding', () => {
    const cards=caseFile.cards.map(card=>({id:card.id,title:card.title,text:card.text,facts:[]}));
    const findings=caseFile.findings.map(f=>({id:f.id,title:f.text,available:true,blocked:false,status:f.proof,proof:f.proof}));
    const notebook=fixture({cards,findings});
    const custody=caseFile.findings.find(f=>f.id==='custody')!;
    const door=caseFile.findings.find(f=>f.id==='door')!;
    const report:Report={filed:true,headline:[`${custody.id} [${custody.proof}] — ${custody.text}`]};
    const props={notebook,selectedFindings:[],archivedReport:report,onToggleFinding:vi.fn()};
    const html=renderToStaticMarkup(createElement(ReportView,props));
    const reveal=html.match(/<section class="case-closeout-reveal".*?<\/section>/s)?.[0] ?? '';
    expect(reveal).toContain('The signature came first.');
    for(const time of ['07:42','07:55','08:16'])expect(reveal).toContain(`<time dateTime="${time}">${time}</time>`);
    expect(reveal).toContain('34 minutes from signature to public claim.');
    expect(reveal).not.toMatch(/June Bell|financial motive|Crate #11|tie S-441/);
    expect(html).toContain('Your findings are on record');
    expect(html).not.toContain('Capsule recovery on record');
    const other=renderToStaticMarkup(createElement(ReportView,{...props,archivedReport:{filed:true,headline:[`${door.id} [${door.proof}] — ${door.text}`]}}));
    expect(other).not.toContain('Custody chronology');
    const missing=renderToStaticMarkup(createElement(ReportView,{...props,notebook:fixture({...notebook,cards:cards.filter(card=>card.id!=='handoff')})}));
    expect(missing).not.toContain('Custody chronology');
    expect(missing).toContain('The signed acknowledgment and later bulletin are now part of the official record.');
    const draft=renderToStaticMarkup(createElement(ReportView,{...props,archivedReport:null,selectedFindings:['custody'],draftReport:{findings:['custody'],report:{...report,filed:false}}}));
    expect(draft).not.toContain('Custody chronology');
    const protectedReport=renderToStaticMarkup(createElement(ReportView,{...props,notebook:fixture({...notebook,protected:true}),archivedReport:{...report,private_note:'Confidential record'}}));
    expect(protectedReport).toContain('Custody chronology');
    expect(protectedReport.match(/<section class="case-closeout-reveal".*?<\/section>/s)?.[0]).not.toContain('Confidential record');
  });

  it('gives partial closure without implying unfiled findings or revealing a protected identity', () => {
    const report = { filed: true, headline: ['door [Corroborated] — The shift sheet was inaccurate.'], open: ['recovery', 'custody', 'motive'], private_note: 'Confidential record.' };
    const html = renderToStaticMarkup(createElement(ReportView, {
      notebook: fixture({ report }), selectedFindings: [], archivedReport: null, onToggleFinding: vi.fn(), onStartNewCase: vi.fn(),
    }));
    expect(html).toContain('Your findings are on record');
    expect(html).not.toContain('Capsule recovery on record');
    expect(html).toContain('not filed');
    expect(html).toContain('The confidentiality promise remains in force.');
    expect(html).toContain('Start new investigation');
    expect(html).toContain('Case closed');
    expect(html).not.toContain('Findings for publication');
    expect(html).not.toContain('role="checkbox"');
    expect(html).not.toContain('June Bell');
  });
  it('shows supported findings and their proof without revealing unavailable finding text', () => {
    const notebook = fixture({ findings: [
      { id: 'recovery', title: 'A supported public finding', available: true, blocked: false, status: 'Physically verified', proof: 'Physically verified' },
      { id: 'public-june', title: 'Hidden protected identity', available: false, blocked: true, status: 'Protected', proof: 'Corroborated' },
      { id: 'motive', title: 'Hidden motive detail', available: false, blocked: false, status: 'Open', proof: 'Documented' },
    ] });
    const html = renderToStaticMarkup(createElement(ReportView, { notebook, selectedFindings: ['recovery'], archivedReport: null, onToggleFinding: vi.fn() }));
    expect(html).toContain('A supported public finding');
    expect(html).toContain('Physically verified');
    expect(html).toContain('1 of 1 selected');
    expect(html).toContain('Identify panel operator');
    expect(html).toContain('The Desk tracks 2 core findings. One additional identification is optional, if independently supported. File only what you can prove.');
    expect(html).toContain('Protected');
    expect(html).not.toContain('Hidden protected identity');
    expect(html).not.toContain('Hidden motive detail');
    expect(html.match(/role="checkbox"/g)).toHaveLength(1);
    expect(html).toContain('aria-labelledby="finding-recovery-title"');
    expect(html).toContain('aria-describedby="finding-recovery-proof"');
  });

  it('never substitutes a stale draft for the immutable archive and hides further filing actions', () => {
    const notebook = fixture({ report: { headline: ['Draft content'], private_note: 'Private material', filed: false } });
    const html = renderToStaticMarkup(createElement(ReportView, {
      notebook, selectedFindings: [], archivedReport: { headline: ['Historical content'], filed: true }, onToggleFinding: vi.fn(),
    }));
    expect(html).not.toContain('Last draft preview');
    expect(html).not.toContain('Draft content');
    expect(html).not.toContain('Private material');
    expect(html).toContain('Filed public report');
    expect(html).toContain('Historical content');
    expect(html).not.toContain('Findings for publication');
    const failedProjection = renderToStaticMarkup(createElement(ReportView, {
      notebook: null, selectedFindings: [], archivedReport: { headline: ['Filed despite projection failure'], filed: true }, onToggleFinding: vi.fn(), onStartNewCase: vi.fn(), newCaseDisabled: true,
    }));
    expect(failedProjection).toContain('Filed despite projection failure');
    expect(failedProjection).toMatch(/<button[^>]+disabled=""[^>]*>Start new investigation/);
    expect(renderToStaticMarkup(createElement(ReportActions, { closed: true, busy: false, hasNotebook: true, hasSelection: true, onPreview: vi.fn(), onRequestFile: vi.fn() }))).toBe('');
    const dock = renderToStaticMarkup(createElement(ReportActions, { busy: false, hasNotebook: false, hasSelection: true, onPreview: vi.fn(), onRequestFile: vi.fn() }));
    expect(dock.match(/ disabled=""/g)).toHaveLength(2);
  });

  it('sorts recorded slots by actual chronology and highlights only real differences between two passes', () => {
    const p1 = { '1846-arthur': 'inside', '1842-arthur': 'desk', '1844-carton': 'unknown' } as const;
    const p2 = { '1846-arthur': 'inside', '1842-arthur': 'alley', '1844-carton': 'unknown' } as const;
    const html = compare(fixture({ passes: [{ pass: 1, board: p1 }, { pass: 2, board: p2 }] }));
    expect(html).toContain('1 of 3 changed');
    expect(html.match(/data-changed="true"/g)).toHaveLength(1);
    expect(html.indexOf('18:42:00')).toBeLessThan(html.indexOf('18:44:30'));
    expect(html.indexOf('18:44:30')).toBeLessThan(html.indexOf('18:46:00'));
    expect(html).toContain('Unknown');
    const onePass = compare(fixture({ passes: [{ pass: 2, board: p2 }] }));
    expect(onePass).toContain('One pass recorded');
    expect(onePass).not.toContain('data-changed="true"');
    expect(onePass).toContain('Not recorded');
  });

  it('distinguishes conflicting known accounts from unresolved or missing updates', () => {
    const p1 = { '1842-arthur': 'desk', '1844-carton': 'unknown', '1846-arthur': 'inside' } as const;
    const p2 = { '1842-arthur': 'alley', '1844-carton': 'tailgate' } as const;
    const html = compare(fixture({ passes: [{ pass: 1, board: p1 }, { pass: 2, board: p2 }] }));
    expect(html).toContain('3 of 3 changed');
    expect(html.match(/data-contradiction="true"/g)).toHaveLength(1);
    expect(html.match(/Conflicting values/g)).toHaveLength(1);
    expect(html.match(/>Changed</g)).toHaveLength(2);
  });

  it('formats the authored public report without inventing a filed time or signed admission', () => {
    const notebook = fixture({ report: {
      filed: true,
      headline: [
        'recovery [Physically verified] — The capsule was recovered.',
        'Signed admission: Arthur corrected his opening statement.',
        'Unstructured source note.',
      ],
    } });
    const html = renderToStaticMarkup(createElement(ReportView, { notebook, selectedFindings: [], archivedReport: null, onToggleFinding: vi.fn() }));
    expect(html).toContain('Official record');
    expect(html).not.toMatch(/<h2[^>]*tabindex="-1"[^>]*>Official record<\/h2>/);
    expect(html).toContain('Filed public report');
    expect(html).toContain('Physically verified');
    expect(html).toContain('Locate the capsule');
    expect(html).toContain('The capsule was recovered.');
    expect(html).toContain('Signed admission');
    expect(html).toContain('Arthur corrected his opening statement.');
    expect(html).toContain('Unstructured source note.');
    expect(html).not.toContain('09:00');
    const potential = { filed: false, headline: ['All available content.'] };
    const notebookWithAvailable = fixture({ report: potential, findings: [
      { id: 'recovery', title: 'Recovery available', available: true, blocked: false, status: 'Open', proof: 'Documented' },
    ] });
    const baseProps = { notebook: notebookWithAvailable, selectedFindings: ['recovery'], archivedReport: null, onToggleFinding: vi.fn() };
    const unpreviewed = renderToStaticMarkup(createElement(ReportView, baseProps));
    expect(unpreviewed).not.toContain('Last draft preview');
    expect(unpreviewed).not.toContain('All available content.');
    const explicitDraft = { findings: ['recovery'], report: { filed: false, headline: ['Draft content.'] } };
    const draft = renderToStaticMarkup(createElement(ReportView, { ...baseProps, draftReport: explicitDraft }));
    expect(draft).toContain('Draft content.');
    expect(draft).toContain('<h2 tabindex="-1">Last draft preview</h2>');
    expect(renderToStaticMarkup(createElement(ReportView, { ...baseProps, selectedFindings: [], draftReport: explicitDraft }))).not.toContain('Draft content.');
    expect(draft).toContain('Draft — not filed');
    expect(draft).not.toContain('Filed public report');
    expect(draft).not.toContain('Signed admission');
    expect(draft).toContain('Findings for publication');
  });

  it('focuses and scrolls only distinct visible accepted draft previews', () => {
    const draft = { findings: ['recovery'], report: { filed: false, headline: ['Draft content.'] } };
    const panel = { clientHeight: 320, scrollTop: 430 };
    const focus = vi.fn();
    const closest = vi.fn((selector: string) => selector === '#panel' ? panel : null);
    const heading = { closest, focus } as unknown as HTMLElement;
    focusFreshReportPreview(null, draft, heading);
    expect(panel.scrollTop).toBe(0);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(focus).toHaveBeenCalledTimes(1);
    panel.scrollTop = 180;
    focusFreshReportPreview(draft, draft, heading);
    focusFreshReportPreview(draft, null, heading);
    focusFreshReportPreview(draft, { ...draft }, null);
    focusFreshReportPreview(draft, { ...draft, report: { ...draft.report, filed: true } }, heading);
    expect(panel.scrollTop).toBe(180);
    expect(focus).toHaveBeenCalledTimes(1);
    closest.mockImplementation(selector => selector === '[inert]' ? panel : null);
    focusFreshReportPreview(null, draft, heading);
    expect(panel.scrollTop).toBe(180);
    expect(focus).toHaveBeenCalledTimes(1);
    closest.mockImplementation(selector => selector === '#panel' ? panel : null);
    panel.clientHeight = 0;
    focusFreshReportPreview(null, draft, heading);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('keeps a fresh private addendum reviewable without requiring any public finding', () => {
    const props = { notebook: fixture({ report: { filed: false, private_note: 'Private correction', headline: ['All available summary'] } }), selectedFindings: [], archivedReport: null, onToggleFinding: vi.fn() };
    const open = renderToStaticMarkup(createElement(ReportView, props));
    expect(open).toContain('Private addendum (not public)');
    expect(open).toContain('Private correction');
    expect(open).not.toContain('All available summary');
    expect(renderToStaticMarkup(createElement(ReportView, { ...props, notebook: null }))).not.toContain('Private correction');
  });

  it('offers the actual selected witness a second pass only when available, without a redundant disabled CTA', () => {
    const empty = compare(fixture());
    expect(empty).toContain('Open reconstruction board');
    expect(empty).not.toContain('Start second pass for Arthur');
    const june = compare(fixture(), 'june');
    expect(june).toContain('Start second pass for June');
    expect(june).toContain('Second pass: June Bell');
  });

  it('orders timeline records by authored chronology, groups the actual periods and preserves limitations', () => {
    const items: TimelineItem[] = [
      { id: 'bulletin', time: '07:55 → 08:16', title: 'Morning bulletin', text: 'Morning source', caveat: 'Publication time limit' },
      { id: 'transfer', time: '17:40', title: 'Transfer order', text: 'Evening source', caveat: 'Destination not recorded' },
      { id: 'door', time: '18:42–18:46', title: 'Door record', text: 'Door source', caveat: 'Badge does not identify bearer' },
    ];
    const html = renderToStaticMarkup(createElement(TimelineView, { notebook: fixture({ timeline: items, cards: items.map(item => ({ id: item.id, title: item.title, text: item.text, facts: [] })) }), onOpenLeads: vi.fn(), onOpenEvidence: vi.fn() }));
    expect(html).toContain('Previous evening &amp; overnight');
    expect(html).toContain('This morning');
    expect(html.indexOf('Transfer order')).toBeLessThan(html.indexOf('Door record'));
    expect(html.indexOf('Door record')).toBeLessThan(html.indexOf('Morning bulletin'));
    expect(html).toContain('Badge does not identify bearer');
    expect(html).not.toContain('Unspecified time');
    expect(renderToStaticMarkup(createElement(TimelineView, { notebook: fixture(), onOpenLeads: vi.fn(), onOpenEvidence: vi.fn() }))).toContain('Check leads');
  });
});

describe('immutable filed closeout provenance', () => {
  it('uses exact actual Blood available IDs for optional counts and includes only selected findings', async () => {
    const buf = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
    const run = await openBloodWasm(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    const send = <T>(state: EngineState | undefined, command: Record<string, unknown>) =>
      run<T>({ case_file: caseFile, state, command }, 'investigation\n');
    const start = send<EngineState>(undefined, { op: 'start' });
    function search(ids: string[]) {
      let state = start;
      for (const id of ids) {
        state = send<EngineState>(state, { op: 'search', id });
        expect(state.error).toBeUndefined();
      }
      return state;
    }
    const all = search(['security', 'panel', 'alley', 'coat-rack', 'roster', 'runner', 'maintenance', 'annex', 'crate-11', 'press', 'clerk', 'archive', 'donor']);
    function renderFiled(state: EngineState, findings: string[]) {
      const report = send<Report>(state, { op: 'file', findings });
      expect(report.filed).toBe(true);
      const html = renderToStaticMarkup(createElement(ReportView, {
        notebook: fixture({ report: { headline: ['Unfiled stale draft'] } }),
        selectedFindings: ['motive'], archivedReport: report, onToggleFinding: vi.fn(),
      }));
      const closeout = html.match(/<section class="case-closeout".*?<\/section>/s)?.[0] ?? '';
      expect(closeout).not.toBe('');
      expect(html).not.toContain('Unfiled stale draft');
      return { report, closeout, html };
    }
    const recovery = renderFiled(all, ['recovery']);
    expect(recovery.report.available).toEqual(['recovery', 'door', 'public-june', 'custody', 'motive']);
    expect(recovery.report.open).toEqual(['door', 'custody', 'motive']);
    expect(recovery.closeout).toContain('<strong>1</strong> finding filed');
    expect(recovery.closeout).toContain('<strong>3</strong> core findings not filed');
    expect(recovery.closeout).toContain('<strong>1</strong> optional finding not filed');
    expect(recovery.closeout).toContain('The clerk can bring the sealed capsule');
    expect(recovery.closeout).not.toContain('signed acknowledgment and later bulletin');
    expect(recovery.closeout).not.toContain('financial motive');

    const custody = renderFiled(search(['press','clerk']), ['custody']);
    expect(custody.report.available).toEqual(['custody']);
    expect(custody.closeout).toContain('The signed acknowledgment and later bulletin');
    expect(custody.closeout).not.toContain('Capsule recovery on record');
    expect(custody.closeout).not.toContain('optional finding');
    expect(custody.closeout).not.toContain('sealed capsule');

    const identity = renderFiled(all, ['public-june']);
    expect(identity.closeout).toContain('corroborated panel identification');
    expect(identity.closeout).toContain('<strong>4</strong> core findings not filed');
    expect(identity.closeout).not.toContain('optional finding');
    expect(identity.closeout).not.toContain('June Bell');

    const full = renderFiled(all, ['recovery', 'door', 'public-june', 'custody', 'motive']);
    expect(full.closeout).toContain('<strong>5</strong> findings filed');
    expect(full.closeout).not.toContain('not filed');
    expect(full.closeout).toContain('possible financial motive, not a proved funding ultimatum');

    const offer = send<EngineState>(all, { op: 'commit', id: 'june', mode: 'question', cards: ['panel', 'alley'], choice: 'request-privacy' });
    const protectedState = send<EngineState>(offer, { op: 'accept' });
    const protectedCase = renderFiled(protectedState, ['door']);
    expect(protectedCase.report.available).not.toContain('public-june');
    expect(protectedCase.closeout).toContain('The confidentiality promise remains in force.');
    expect(protectedCase.closeout).toContain('private personnel record');
    expect(protectedCase.closeout).not.toContain('optional finding');
    expect(protectedCase.closeout).not.toContain('June Bell');
    expect(protectedCase.closeout).not.toContain('sealed capsule');
  });
});
