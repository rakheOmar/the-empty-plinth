import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LeadsView } from '@/components/LeadsView';
import { CompareView } from '@/components/CompareView';
import { createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import { captureReferralPassCue, getReferralPassCue, getWitnessReferrals } from '@/lib/witness-referrals';
import { createInitialState, gameReducer, type GameEvent } from '@/state/game-machine';
import { createGameOperations } from '@/state/game-operations';
import type { LeadDiscovery, Notebook, WitnessId } from '@/types/game';

const noop = () => {};

async function realCase() {
  const buffer = readFileSync(fileURLToPath(new URL('../../engine/build/engine.wasm', import.meta.url)));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  vi.stubGlobal('fetch', async () => new Response(bytes));
  return createBloodEngine();
}

function collect(engine: BloodEngine, leadId: string, witness: WitnessId) {
  const before = engine.getNotebook(witness, null);
  const { addedIds } = engine.search(leadId);
  const notebook = engine.getNotebook(witness, null);
  const discovery: LeadDiscovery = { leadId, cards: notebook.cards.filter(card => addedIds.includes(card.id)) };
  const cue = captureReferralPassCue(before, notebook, discovery);
  return { notebook, discovery: cue ? { ...discovery, referralPassCue: cue } : discovery };
}

function renderLeads(notebook: Notebook, discovery: LeadDiscovery | null, closed = false, busy = false) {
  const onReviewReferralPass = vi.fn();
  const html = renderToStaticMarkup(createElement(LeadsView, {
    notebook, closed, busy, lastDiscovery: discovery, onSearch: noop, onGateMistake: noop,
    onDismissDiscovery: noop, onOpenEvidence: noop, onAttachAndInterview: noop, onReviewReferralPass,
  }));
  expect(onReviewReferralPass).not.toHaveBeenCalled();
  return html;
}

function reviewState(notebook: Notebook, discovery: LeadDiscovery) {
  let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
  state = gameReducer(state, { type: 'NAVIGATE', route: 'leads' });
  state = gameReducer(state, { type: 'SET_QUESTION', question: 'Unsent draft that should be preserved.' });
  state = gameReducer(state, { type: 'PIN_CARDS', cardIds: ['program'] });
  return { ...state, lastDiscovery: discovery };
}

async function satoReferral() {
  const engine = await realCase();
  const question = 'Who keeps the official custody paperwork for the opening?';
  engine.commit({ op: 'commit', mode: 'ask', id: 'sato', stance: 'cite-policy', cards: ['program'], question,
    choice: 'custody-referral', answer: 'The clerk handles the ceremony packet.' });
  return { engine, question };
}

describe('optional second-pass cue follows a real witness referral and genuinely new evidence', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('points from an actual Sato referral discovery to her existing pass, without performing any operation', async () => {
    const { engine, question } = await satoReferral();
    const before = engine.getNotebook('sato', null);
    expect(getWitnessReferrals(before, 'sato')).toEqual([expect.objectContaining({ leadId: 'clerk', turnIndex: 0 })]);
    expect(getReferralPassCue(before, null)).toBeNull();
    expect(renderLeads(before, null)).not.toContain('Review Mina’s first pass');
    let searchState = gameReducer(gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: before }), { type: 'NAVIGATE', route: 'leads' });
    const interview = vi.fn(async () => {});
    const operations = createGameOperations({ readState: () => searchState, getEngine: () => engine, interview, play: noop, dispatch: event => {
      const next = gameReducer(searchState, event);
      if (next === searchState) return false;
      searchState = next;
      return true;
    } });
    expect(await operations.execute({ kind: 'search', leadId: 'clerk' })).toBe(true);
    const notebook = searchState.notebook!;
    const discovery = searchState.lastDiscovery!;
    expect(discovery.cards.map(card => card.id)).toEqual(['handoff']);
    expect(discovery.referralPassCue).toEqual({ witnessId: 'sato', turnIndex: 0 });
    expect(interview).not.toHaveBeenCalled();
    expect(getWitnessReferrals(notebook, 'sato')).toEqual([]);
    const cue = getReferralPassCue(notebook, discovery)!;
    expect(cue).toEqual({ witnessId: 'sato', turnIndex: 0 });
    const raw = engine.getState();
    const html = renderLeads(notebook, discovery);
    expect(html).toContain('Mina’s earlier answer pointed you here.');
    expect(html).toContain('Review Mina’s first pass');
    expect(html).not.toContain('Review Arthur’s first pass');
    expect(html).not.toContain('Start second pass');
    expect(html).not.toContain('Reporter&#x27;s bulletin copy');
    expect(renderLeads(notebook, discovery, true)).not.toContain('Review Mina’s first pass');
    expect(renderLeads(notebook, discovery, false, true)).toMatch(/<button[^>]+disabled=""[^>]*>Review Mina’s first pass/);

    const state = reviewState(notebook, discovery);
    const event: GameEvent = { type: 'REVIEW_REFERRAL_PASS', discovery, expected: cue };
    const reviewed = gameReducer(state, event);
    expect(reviewed.witness).toBe('sato');
    expect(reviewed.route).toBe('compare');
    expect(reviewed.notebook).toBe(state.notebook);
    expect(reviewed.pinned).toEqual(state.pinned);
    expect(reviewed.question).toBe(state.question);
    expect(reviewed.questionRevision).toBe(state.questionRevision);
    expect(reviewed.scrollResetToken).toBe(state.scrollResetToken + 1);
    expect(reviewed.lastDiscovery).toBe(discovery);
    expect(reviewed.activeOperationId).toBeNull();
    expect(reviewed.confirmModal).toBeNull();
    expect(reviewed.asyncStatus).toBe('idle');
    expect(engine.getState()).toEqual(raw);
    const passHtml = renderToStaticMarkup(createElement(CompareView, { notebook, witness: reviewed.witness,
      busy: false, onOpenBoard: noop, onRequestRewind: noop }));
    expect(passHtml).toContain(question);
    expect(passHtml).toContain('Start second pass for Mina');
    expect(notebook.witnesses.find(w => w.id === 'sato')?.pass).toBe(1);
  });

  it('offers the same cue for Arthur’s actual question referral and hides it after the exhibit has been presented or rewind used', async () => {
    const engine = await realCase();
    for (const lead of ['security', 'panel', 'alley']) engine.search(lead);
    engine.commit({ op: 'commit', mode: 'ask', id: 'arthur', stance: 'reassure', cards: ['alley', 'panel'],
      question: 'Why were you outside, and what was in the carton?', choice: 'trace-carton', answer: 'Tom left a carton for this morning.' });
    const before = engine.getNotebook('arthur', null);
    expect(getWitnessReferrals(before, 'arthur').some(referral => referral.leadId === 'coat-rack')).toBe(true);
    const { notebook, discovery } = collect(engine, 'coat-rack', 'arthur');
    expect(discovery.cards.map(card => card.id)).toEqual(['urn']);
    expect(getReferralPassCue(notebook, discovery)).toEqual({ witnessId: 'arthur', turnIndex: 0 });
    expect(renderLeads(notebook, discovery)).toContain('Review Arthur’s first pass');
    engine.commit({ op: 'commit', mode: 'ask', id: 'arthur', stance: 'press', cards: ['urn'], question: 'What was the urn for?', choice: 'statement', answer: 'It was for the ceremony.' });
    expect(getReferralPassCue(engine.getNotebook('arthur', null), discovery)).toBeNull();
    engine.rewind('arthur');
    expect(getReferralPassCue(engine.getNotebook('arthur', null), discovery)).toBeNull();
  });

  it('does not confuse documentary searches, formal questionless tips, or an already-known exhibit with a repeatable question', async () => {
    const documentary = await realCase();
    documentary.search('press');
    const ordinary = collect(documentary, 'clerk', 'sato');
    expect(getReferralPassCue(ordinary.notebook, ordinary.discovery)).toBeNull();
    expect(ordinary.discovery.referralPassCue).toBeUndefined();
    const later = await realCase();
    later.search('security');
    later.search('alley');
    const earlier = collect(later, 'coat-rack', 'arthur');
    expect(earlier.discovery.referralPassCue).toBeUndefined();
    later.commit({ op: 'commit', mode: 'ask', id: 'arthur', stance: 'reassure', cards: ['alley'],
      question: 'Why were you outside, and what was in the carton?', choice: 'trace-carton', answer: 'Tom left a carton for this morning.' });
    const afterLateReferral = later.getNotebook('arthur', null);
    expect(afterLateReferral.tips).toContain('ask-tom');
    expect(getReferralPassCue(afterLateReferral, earlier.discovery)).toBeNull();
    expect(renderLeads(afterLateReferral, earlier.discovery)).not.toContain('Review Arthur’s first pass');
    expect(captureReferralPassCue(earlier.notebook, afterLateReferral, earlier.discovery)).toBeNull();
    const engine = await realCase();
    engine.search('security');
    engine.commit({ op: 'commit', mode: 'question', id: 'arthur', stance: 'press', cards: ['door'], choice: 'trace-carton' });
    expect(getWitnessReferrals(engine.getNotebook('arthur', null), 'arthur').some(referral => referral.leadId === 'coat-rack')).toBe(true);
    const formal = collect(engine, 'coat-rack', 'arthur');
    expect(getReferralPassCue(formal.notebook, formal.discovery)).toBeNull();
    expect(collect(engine, 'coat-rack', 'arthur').discovery.cards).toEqual([]);
  });

  it('rejects stale, mismatched, private, signed, offered, uncollected, busy, filed or wrong-route review callbacks', async () => {
    const { engine } = await satoReferral();
    const { notebook, discovery } = collect(engine, 'clerk', 'sato');
    const cue = getReferralPassCue(notebook, discovery)!;
    const turn = notebook.transcript.sato[0];
    const state = reviewState(notebook, discovery);
    const event: GameEvent = { type: 'REVIEW_REFERRAL_PASS', discovery, expected: cue };
    const invalidBooks: Notebook[] = [
      { ...notebook, filed: true }, { ...notebook, offered: true }, { ...notebook, tips: [] },
      { ...notebook, leads: [...notebook.leads, { id: 'clerk', title: 'Still open' }] },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, canRewind: false } : w) },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, signed: true } : w) },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, pass: 2 } : w) },
      { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'sato' ? { ...w, available: false } : w) },
      { ...notebook, cards: notebook.cards.filter(card => card.id !== 'handoff') },
      { ...notebook, transcript: { ...notebook.transcript, sato: [{ ...turn, option: 'statement' }] } },
      { ...notebook, transcript: { ...notebook.transcript, sato: [{ ...turn, question: '' }] } },
      { ...notebook, transcript: { ...notebook.transcript, sato: [{ ...turn, answer: '', line: '' }] } },
      { ...notebook, transcript: { ...notebook.transcript, sato: [{ ...turn, shown: ['handoff'] }] } },
      { ...notebook, transcript: { ...notebook.transcript, sato: [{ ...turn, pass: 2 }] } },
    ];
    for (const book of invalidBooks) {
      expect(getReferralPassCue(book, discovery)).toBeNull();
      const stale = { ...state, notebook: book };
      expect(gameReducer(stale, event)).toBe(stale);
    }
    const privateCard = { id: 'correction', title: 'Private correction', text: 'Private record.', facts: [] };
    const privateBook = { ...notebook, protected: true, cards: [...notebook.cards, privateCard] };
    expect(getReferralPassCue(privateBook, { ...discovery, cards: [privateCard] })).toBeNull();
    expect(getReferralPassCue(notebook, { ...discovery, leadId: 'nonexistent' })).toBeNull();
    expect(getReferralPassCue(notebook, { ...discovery, referralPassCue: undefined })).toBeNull();
    expect(getReferralPassCue(notebook, { ...discovery, referralPassCue: { ...cue, turnIndex: 99 } })).toBeNull();
    expect(getReferralPassCue(notebook, { ...discovery, cards: [...discovery.cards, ...discovery.cards] })).toBeNull();
    for (const stale of [
      { ...state, route: 'evidence' as const },
      { ...state, lastDiscovery: null },
      { ...state, lastDiscovery: { ...discovery } },
      { ...state, asyncStatus: 'searching' as const },
      { ...state, notebookRefreshRequired: true },
    ]) expect(gameReducer(stale, event)).toBe(stale);
    expect(gameReducer(state, { ...event, expected: { witnessId: 'arthur', turnIndex: cue.turnIndex } })).toBe(state);
    expect(gameReducer(state, { ...event, expected: { ...cue, turnIndex: 1 } })).toBe(state);
  });
});
