import { describe, expect, it, vi } from 'vitest';
import type { BloodEngine } from '@/lib/blood-engine';
import { createGameOperations } from '@/state/game-operations';
import { canRetryInterview, canStartNewCase, createInitialState, gameReducer, isCaseClosed, isCurrentWitnessInterviewing, type GameEvent } from '@/state/game-machine';
import type { EngineState, InterviewCommand, Report } from '@/types/game';
import { sampleNotebook } from './notebook-fixture';

const ask: InterviewCommand = {
  mode: 'ask', id: 'arthur', stance: 'press', show: [], question: 'Where was the carton?', slot: '',
};
const fileModal = {
  kind: 'file' as const, findings: ['recovery'], title: 'File?', message: 'File report', okLabel: 'File',
};
function deferred() {
  let resolve!: (value?: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness() {
  let notebook = sampleNotebook();
  let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
  const report: Report = { headline: ['June Bell operated the panel.'], filed: false };
  const filed: Report = { headline: ['recovery [physically verified] — Capsule recovered.'], open: ['door', 'custody', 'motive'], filed: true };
  let engineState: EngineState = {};
  notebook = { ...notebook, report };
  const engine = {
    getState: vi.fn(() => engineState),
    getNotebook: vi.fn(() => notebook),
    search: vi.fn((): ReturnType<BloodEngine['search']> => ({ nextState: {}, addedIds: [], addedTitles: [], firstAddedId: null })),
    saveSketch: vi.fn(() => ({})),
    rewind: vi.fn(() => {
      notebook = { ...notebook, witnesses: notebook.witnesses.map(w => w.id === 'arthur' ? { ...w, pass: 2 } : w) };
      return {};
    }),
    accept: vi.fn(() => {
      notebook = { ...notebook, protected: true, report: { headline: ['Confidential finding omitted.'], filed: false } };
      return {};
    }),
    decline: vi.fn(() => ({})),
    preview: vi.fn(() => report),
    file: vi.fn(() => {
      notebook = { ...notebook, filed: true, report: filed };
      return { nextState: { filed: true, protected: notebook.protected }, report: filed };
    }),
  };
  const interview = vi.fn(async (_engine: BloodEngine, _command: InterviewCommand, _signal: AbortSignal): Promise<unknown> => {});
  const play = vi.fn();
  const dispatch = (event: GameEvent) => {
    const next = gameReducer(state, event);
    if (next === state) return false;
    state = next;
    return true;
  };
  let current: BloodEngine | null = engine as unknown as BloodEngine;
  const operations = createGameOperations({ readState: () => state, dispatch, getEngine: () => current, interview, play });
  return {
    operations, engine, interview, play, dispatch, state: () => state, disconnect: () => { current = null; }, filed,
    recordInterview: () => { engineState = { ...engineState }; },
  };
}

describe('operation admission and completion', () => {
  it('does not execute rejected commands and admits only one same-tick request', async () => {
    const h = harness();
    expect(await h.operations.execute({ kind: 'interview', command: { ...ask, id: 'june' } })).toBe(false);
    expect(await h.operations.execute({ kind: 'interview', command: { ...ask, question: '' } })).toBe(false);
    expect(await h.operations.execute({ kind: 'interview', command: { ...ask, question: '😀'.repeat(126) } })).toBe(false);
    expect(h.interview).not.toHaveBeenCalled();

    const q = deferred();
    h.interview.mockReturnValueOnce(q.promise);
    const first = h.operations.execute({ kind: 'interview', command: ask });
    const duplicate = h.operations.execute({ kind: 'interview', command: ask });
    expect(await duplicate).toBe(false);
    expect(h.interview).toHaveBeenCalledTimes(1);
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    q.resolve();
    expect(await first).toBe(true);
    expect(h.state().asyncStatus).toBe('idle');

    const search = h.operations.execute({ kind: 'search', leadId: 'security' });
    const secondSearch = h.operations.execute({ kind: 'search', leadId: 'security' });
    expect(await secondSearch).toBe(false);
    expect(await search).toBe(true);
    expect(h.engine.search).toHaveBeenCalledTimes(1);
  });

  it.each(['response', 'cancel', 'failure'])('preserves unsaved investigator sketch edits during an interview (%s)', async outcome => {
    const h = harness();
    const q = deferred();
    h.interview.mockReturnValueOnce(q.promise);
    const run = h.operations.execute({ kind: 'interview', command: ask });
    await Promise.resolve();
    const before = h.state().notebook;
    h.dispatch({ type: 'NAVIGATE', route: 'board' });
    h.dispatch({ type: 'SET_BOARD_VIEW', view: 'sketch' });
    h.dispatch({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'desk' });
    expect(h.state().notebook).toBe(before);
    expect(h.interview.mock.calls[0][1]).toEqual(ask);
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(await h.operations.execute({ kind: 'save-sketch' })).toBe(false);
    expect(h.engine.search).not.toHaveBeenCalled();
    expect(h.engine.saveSketch).not.toHaveBeenCalled();
    if (outcome === 'cancel') {
      expect(h.operations.cancelInterview(h.state().activeOperationId!)).toBe(true);
      q.resolve();
    } else if (outcome === 'failure') q.reject(new Error('offline'));
    else q.resolve();
    await run;
    expect(h.state().asyncStatus).toBe('idle');
    expect(h.state().draftBoard).toEqual({ '1842-arthur': 'desk' });
    expect(h.state().notebook?.investigatorSketch).toEqual(before?.investigatorSketch);
    expect(await h.operations.execute({ kind: 'save-sketch' })).toBe(true);
    expect(h.engine.saveSketch).toHaveBeenCalledTimes(1);
    expect(h.engine.saveSketch).toHaveBeenCalledWith(expect.objectContaining({ placements: expect.objectContaining({ '1842-arthur': 'desk' }) }));
  });

  it('preserves newer draft edits and clears only an unchanged submitted question', async () => {
    const h = harness();
    h.dispatch({ type: 'SET_QUESTION', question: ask.question });
    const q = deferred();
    h.interview.mockReturnValueOnce(q.promise);
    const run = h.operations.execute({ kind: 'interview', command: ask });
    h.dispatch({ type: 'SET_QUESTION', question: 'next draft' });
    h.dispatch({ type: 'SET_QUESTION', question: ask.question });
    q.resolve();
    await run;
    expect(h.state().question).toBe(ask.question);
    await h.operations.execute({ kind: 'interview', command: ask });
    expect(h.state().question).toBe('');

    const pending = deferred();
    h.interview.mockReturnValueOnce(pending.promise);
    h.dispatch({ type: 'SET_QUESTION', question: ask.question });
    const another = h.operations.execute({ kind: 'interview', command: ask });
    h.dispatch({ type: 'SELECT_WITNESS', witnessId: 'sato' });
    h.dispatch({ type: 'SET_QUESTION', question: 'Question for Sato' });
    pending.resolve();
    await another;
    expect(h.state().question).toBe('Question for Sato');
    expect(h.interview.mock.calls.at(-1)?.[1].id).toBe('arthur');
  });

  it.each(['pending', 'retry'] as const)('preserves the newer same-question evidence and stance draft when an older %s settles', async scenario => {
    const h = harness();
    h.dispatch({ type: 'NAVIGATE', route: 'witness' });
    h.dispatch({ type: 'SET_QUESTION', question: ask.question });
    let transport = deferred();
    h.interview.mockReturnValueOnce(transport.promise);
    let run = h.operations.execute({ kind: 'interview', command: ask });
    await Promise.resolve();
    if (scenario === 'retry') {
      transport.reject(new Error('Controlled transport failure'));
      expect(await run).toBe(false);
      expect(canRetryInterview(h.state())).toBe(true);
    }

    h.dispatch({ type: 'NAVIGATE', route: 'evidence' });
    h.dispatch({ type: 'PIN_CARDS', cardIds: ['accession'] });
    h.dispatch({ type: 'NAVIGATE', route: 'witness' });
    h.dispatch({ type: 'SET_STANCE', stance: 'reassure' });
    const revision = h.state().questionRevision;
    expect(h.state()).toMatchObject({ question: ask.question, pinned: ['accession'], stance: 'reassure' });
    if (scenario === 'retry') {
      transport = deferred();
      h.interview.mockReturnValueOnce(transport.promise);
      run = h.operations.execute({ kind: 'retry' });
      await Promise.resolve();
    }
    expect(h.interview.mock.calls.at(-1)?.[1]).toEqual(ask);
    transport.resolve();
    expect(await run).toBe(true);
    expect(h.state()).toMatchObject({ question: ask.question, questionRevision: revision, pinned: ['accession'], stance: 'reassure', lastInterview: null });
    expect(h.interview).toHaveBeenCalledTimes(scenario === 'retry' ? 2 : 1);
    expect(h.engine.getNotebook).toHaveBeenCalledTimes(1);
  });

  it.each([
    { type: 'PIN_CARDS', cardIds: ['accession'] },
    { type: 'SET_STANCE', stance: 'reassure' },
    { type: 'SET_MODE', mode: 'question' },
    { type: 'SELECT_WITNESS', witnessId: 'sato' },
  ] satisfies GameEvent[])('keeps the current draft when just $type changes during a pending request', async edit => {
    const h = harness();
    h.dispatch({ type: 'SET_QUESTION', question: ask.question });
    const transport = deferred();
    h.interview.mockReturnValueOnce(transport.promise);
    const run = h.operations.execute({ kind: 'interview', command: ask });
    await Promise.resolve();
    expect(h.dispatch(edit)).toBe(true);
    const revision = h.state().questionRevision;
    transport.resolve();
    expect(await run).toBe(true);
    expect(h.state().question).toBe(ask.question);
    expect(h.state().questionRevision).toBe(revision);
    expect(h.interview.mock.calls[0][1]).toEqual(ask);
    expect(h.interview).toHaveBeenCalledTimes(1);
  });

  it('clears a fully matching ask when reversible context changes are undone before settlement', async () => {
    const h = harness();
    h.dispatch({ type: 'SET_QUESTION', question: ask.question });
    const transport = deferred();
    h.interview.mockReturnValueOnce(transport.promise);
    const run = h.operations.execute({ kind: 'interview', command: ask });
    await Promise.resolve();
    h.dispatch({ type: 'NAVIGATE', route: 'evidence' });
    h.dispatch({ type: 'PIN_CARDS', cardIds: ['accession'] });
    h.dispatch({ type: 'UNPIN', cardId: 'accession' });
    h.dispatch({ type: 'SET_STANCE', stance: 'reassure' });
    h.dispatch({ type: 'SET_STANCE', stance: 'press' });
    h.dispatch({ type: 'SET_MODE', mode: 'question' });
    h.dispatch({ type: 'SET_MODE', mode: 'ask' });
    h.dispatch({ type: 'SELECT_WITNESS', witnessId: 'sato' });
    h.dispatch({ type: 'SELECT_WITNESS', witnessId: 'arthur' });
    transport.resolve();
    expect(await run).toBe(true);
    expect(h.state()).toMatchObject({ question: '', pinned: [], stance: 'press', mode: 'ask', witness: 'arthur', route: 'evidence' });
    expect(h.interview).toHaveBeenCalledTimes(1);
  });

  it('clears an unchanged retry draft and never clears a draft that only becomes matching after retry admission', async () => {
    for (const changedBeforeRetry of [false, true]) {
      const h = harness();
      h.dispatch({ type: 'SET_QUESTION', question: ask.question });
      h.interview.mockRejectedValueOnce(new Error('Controlled transport failure'));
      expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
      if (changedBeforeRetry) h.dispatch({ type: 'PIN_CARDS', cardIds: ['accession'] });
      const transport = deferred();
      h.interview.mockReturnValueOnce(transport.promise);
      const run = h.operations.execute({ kind: 'retry' });
      await Promise.resolve();
      if (changedBeforeRetry) h.dispatch({ type: 'UNPIN', cardId: 'accession' });
      transport.resolve();
      expect(await run).toBe(true);
      expect(h.state().question).toBe(changedBeforeRetry ? ask.question : '');
      expect(h.interview.mock.calls.map(call => call[1])).toEqual([ask, ask]);
      expect(h.engine.getNotebook).toHaveBeenCalledTimes(1);
    }
  });

  it('retries one failed interview despite navigation, never a successful command after unrelated failure', async () => {
    const h = harness();
    h.interview.mockRejectedValueOnce(new Error('timeout'));
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    expect(canRetryInterview(h.state())).toBe(true);
    h.dispatch({ type: 'NAVIGATE', route: 'leads' });
    expect(h.state().toast).toBeNull();
    expect(canRetryInterview(h.state())).toBe(true);
    expect(await h.operations.execute({ kind: 'retry' })).toBe(true);
    expect(h.state().lastInterview).toBeNull();

    h.engine.search.mockImplementationOnce(() => { throw new Error('unrelated search error'); });
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(canRetryInterview(h.state())).toBe(false);
    expect(await h.operations.execute({ kind: 'retry' })).toBe(false);
    expect(h.interview).toHaveBeenCalledTimes(2);

    h.interview.mockRejectedValueOnce(new Error('timeout')).mockRejectedValueOnce(new Error('timeout'));
    await h.operations.execute({ kind: 'interview', command: ask });
    await h.operations.execute({ kind: 'retry' });
    expect(canRetryInterview(h.state())).toBe(false);
  });

  it('does not display a pending or retryable Arthur interview under Sato', async () => {
    const h = harness();
    const q = deferred();
    h.interview.mockReturnValueOnce(q.promise);
    const run = h.operations.execute({ kind: 'interview', command: ask });
    expect(isCurrentWitnessInterviewing(h.state())).toBe(true);
    h.dispatch({ type: 'SELECT_WITNESS', witnessId: 'sato' });
    expect(isCurrentWitnessInterviewing(h.state())).toBe(false);
    expect(h.state().asyncStatus).toBe('interviewing');
    await Promise.resolve();
    q.reject(new Error('connection dropped'));
    expect(await run).toBe(false);
    expect(canRetryInterview(h.state())).toBe(false);
    expect(await h.operations.execute({ kind: 'retry' })).toBe(false);
    expect(h.interview).toHaveBeenCalledTimes(1);
    h.dispatch({ type: 'SELECT_WITNESS', witnessId: 'arthur' });
    expect(canRetryInterview(h.state())).toBe(true);
    expect(await h.operations.execute({ kind: 'retry' })).toBe(true);
    expect(h.interview.mock.calls.at(-1)?.[1].id).toBe('arthur');
  });

  it('recovers a successful synchronous mutation without repeating or losing its completion', async () => {
    const h = harness();
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('projection failed'); });
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(h.state().toast?.text).toMatch(/was recorded.*Refresh the notebook/);
    expect(h.state().notebookRefreshRequired).toBe(true);
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    expect(h.engine.search).toHaveBeenCalledTimes(1);
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('projection still failed'); });
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(false);
    expect(h.state().notebookRefreshRequired).toBe(true);
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(true);
    expect(h.state().notebookRefreshRequired).toBe(false);
    expect(h.engine.search).toHaveBeenCalledTimes(1);
  });

  it('closes immediately when filing commits even if projection fails, and allows only refresh recovery', async () => {
    const h = harness();
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: fileModal });
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('projection failed'); });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(false);
    expect(isCaseClosed(h.state())).toBe(true);
    expect(h.state().route).toBe('report');
    expect(h.state().archivedReport).toEqual(h.filed);
    expect(h.state().notebookRefreshRequired).toBe(true);
    expect(canStartNewCase(h.state())).toBe(false);
    expect(h.dispatch({ type: 'REQUEST_CONFIRM', modal: { kind: 'new-case', title: 'Restart?', message: '', okLabel: 'Restart' } })).toBe(false);
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('still unavailable'); });
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(false);
    expect(h.state().archivedReport).toEqual(h.filed);
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(true);
    expect(h.engine.file).toHaveBeenCalledTimes(1);
    expect(h.state().archivedReport).toEqual(h.filed);
    expect(h.state().notebook?.report).toEqual(h.filed);
    expect(h.state().notebook?.filed).toBe(true);
    expect(canStartNewCase(h.state())).toBe(true);
  });

  it('recovers a committed confidentiality promise in an open case without replaying it', async () => {
    const h = harness();
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: { kind: 'accept', title: 'Accept?', message: '', okLabel: 'Accept' } });
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('projection failed'); });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(false);
    expect(h.state().notebookRefreshRequired).toBe(true);
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(false);
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(true);
    expect(h.engine.accept).toHaveBeenCalledTimes(1);
    expect(h.state().notebook?.protected).toBe(true);
    expect(h.state().notebook?.report?.headline).toEqual(['Confidential finding omitted.']);
    expect(h.state().archivedReport).toBeNull();
    expect(isCaseClosed(h.state())).toBe(false);
  });

  it('does not retry an already-recorded interview when notebook refresh fails', async () => {
    const h = harness();
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('broken notebook'); });
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    expect(h.state().toast?.text).toMatch(/was recorded/);
    expect(canRetryInterview(h.state())).toBe(false);
    expect(h.state().notebookRefreshRequired).toBe(true);
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(true);
    expect(h.state().notebookRefreshRequired).toBe(false);
    expect(h.interview).toHaveBeenCalledTimes(1);
  });

  it('rejects stale completion and ignores a late cancelled service response', async () => {
    const h = harness();
    const q = deferred();
    h.interview.mockReturnValueOnce(q.promise);
    const run = h.operations.execute({ kind: 'interview', command: ask });
    await Promise.resolve();
    const id = h.state().activeOperationId!;
    expect(h.dispatch({ type: 'OP_SUCCEEDED', id: id - 1, notebook: sampleNotebook() })).toBe(false);
    expect(h.state().activeOperationId).toBe(id);
    h.operations.reset();
    h.disconnect();
    expect(h.interview.mock.calls[0][2].aborted).toBe(true);
    q.resolve();
    expect(await run).toBe(false);
    expect(h.engine.getNotebook).not.toHaveBeenCalled();
  });

  it('cancels an admitted interview before its adapter starts, without clearing a draft or claiming it failed', async () => {
    const h = harness();
    h.dispatch({ type: 'SET_QUESTION', question: ask.question });
    h.dispatch({ type: 'SET_MODEL_HEALTH', health: 'online', message: 'Minico ready' });
    const run = h.operations.execute({ kind: 'interview', command: ask });
    const id = h.state().activeOperationId!;
    expect(h.operations.canCancelInterview(id)).toBe(true);
    expect(h.operations.cancelInterview(id + 1)).toBe(false);
    expect(h.operations.cancelInterview(id)).toBe(true);
    expect(h.operations.cancelInterview(id)).toBe(false);
    expect(await run).toBe(false);
    expect(h.interview).not.toHaveBeenCalled();
    expect(h.play).not.toHaveBeenCalled();
    expect(h.state()).toMatchObject({ asyncStatus: 'idle', activeOperationId: null, lastInterview: null, modelHealth: 'online', question: ask.question });
    expect(h.state().toast).toEqual({ type: 'info', text: 'Interview cancelled. No testimony was recorded.' });
    expect(canRetryInterview(h.state())).toBe(false);
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(true);
  });

  it.each(['resolve', 'reject'] as const)('aborts the exact in-flight witness and ignores an old adapter that later %s while a newer operation runs', async outcome => {
    const h = harness();
    const prior = deferred();
    h.interview.mockReturnValueOnce(prior.promise);
    const first = h.operations.execute({ kind: 'interview', command: ask });
    await Promise.resolve();
    const priorId = h.state().activeOperationId!;
    h.dispatch({ type: 'SELECT_WITNESS', witnessId: 'sato' });
    h.dispatch({ type: 'NAVIGATE', route: 'evidence' });
    h.dispatch({ type: 'SET_QUESTION', question: 'Do you remember the record?' });
    expect(h.operations.cancelInterview(priorId)).toBe(true);
    expect(h.interview.mock.calls[0][2].aborted).toBe(true);
    expect(h.state().question).toBe('Do you remember the record?');
    expect(h.state().witness).toBe('sato');
    const next = deferred();
    h.interview.mockReturnValueOnce(next.promise);
    const ongoing = h.operations.execute({ kind: 'interview', command: { ...ask, id: 'sato', question: 'Do you remember the record?' } });
    await Promise.resolve();
    const nextId = h.state().activeOperationId;
    expect(nextId).not.toBe(priorId);
    if (outcome === 'resolve') prior.resolve();
    else prior.reject(new Error('Late response dropped'));
    expect(await first).toBe(false);
    expect(h.state().activeOperationId).toBe(nextId);
    expect(h.state().asyncStatus).toBe('interviewing');
    expect(h.operations.cancelInterview(priorId)).toBe(false);
    expect(h.interview.mock.calls[1][2].aborted).toBe(false);
    expect(h.play).not.toHaveBeenCalledWith('error');
    next.resolve();
    expect(await ongoing).toBe(true);
    expect(h.engine.getNotebook).toHaveBeenCalledTimes(1);
  });

  it('cancels a retry without resurrecting it; refuses cancellation of searches', async () => {
    const h = harness();
    h.interview.mockRejectedValueOnce(new Error('Timeout'));
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    const retry = h.operations.execute({ kind: 'retry' });
    expect(h.operations.cancelInterview(h.state().activeOperationId!)).toBe(true);
    expect(await retry).toBe(false);
    expect(canRetryInterview(h.state())).toBe(false);
    expect(h.state().lastInterview).toBeNull();
    const search = h.operations.execute({ kind: 'search', leadId: 'security' });
    expect(h.operations.cancelInterview(h.state().activeOperationId!)).toBe(false);
    expect(await search).toBe(true);
  });

  it.each(['resolve', 'reject'] as const)('refuses a cancel after the engine commits, and handles an adapter that then %s without repeating testimony', async outcome => {
    const h = harness();
    const result = deferred();
    h.interview.mockImplementationOnce(() => { h.recordInterview(); return result.promise; });
    const run = h.operations.execute({ kind: 'interview', command: ask });
    await Promise.resolve();
    const id = h.state().activeOperationId!;
    expect(h.operations.canCancelInterview(id)).toBe(false);
    expect(h.operations.cancelInterview(id)).toBe(false);
    expect(h.interview.mock.calls[0][2].aborted).toBe(false);
    if (outcome === 'resolve') {
      result.resolve();
      expect(await run).toBe(true);
    } else {
      result.reject(new Error('Post-commit adapter failure'));
      expect(await run).toBe(false);
      expect(h.state().toast?.text).toMatch(/Testimony was recorded/);
      expect(h.state().notebookRefreshRequired).toBe(true);
      expect(canRetryInterview(h.state())).toBe(false);
      expect(await h.operations.execute({ kind: 'refresh' })).toBe(true);
    }
    expect(h.interview).toHaveBeenCalledTimes(1);
    expect(h.state().lastInterview).toBeNull();
    expect(h.state().notebookRefreshRequired).toBe(false);
    expect(h.state().toast?.text ?? '').not.toMatch(/cancelled/);
  });

  it('preserves the investigator sketch draft across an actual Arthur pass change', async () => {
    const h = harness();
    h.dispatch({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'desk' });
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: { kind: 'rewind', witnessId: 'arthur', title: 'Rewind?', message: '', okLabel: 'Rewind' } });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(true);
    expect(h.engine.rewind).toHaveBeenCalledWith('arthur');
    expect(h.state().draftBoard).toEqual({ '1842-arthur': 'desk' });
  });

  it('scopes a draft to an explicit preview, then invalidates it after changed selection or later search', async () => {
    const h = harness();
    expect(await h.operations.execute({ kind: 'preview' })).toBe(false);
    h.dispatch({ type: 'TOGGLE_FINDING', findingId: 'recovery' });
    expect(await h.operations.execute({ kind: 'preview' })).toBe(true);
    expect(h.engine.preview).toHaveBeenCalledWith(['recovery']);
    expect(h.state().draftReport?.findings).toEqual(['recovery']);
    h.dispatch({ type: 'TOGGLE_FINDING', findingId: 'recovery' });
    expect(h.state().draftReport).toBeNull();
    h.dispatch({ type: 'TOGGLE_FINDING', findingId: 'recovery' });
    expect(await h.operations.execute({ kind: 'preview' })).toBe(true);
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(true);
    expect(h.state().selectedFindings).toEqual(['recovery']);
    expect(h.state().draftReport).toBeNull();
  });

  it('cannot publish preview completion for a different selection', async () => {
    const h = harness();
    h.dispatch({ type: 'TOGGLE_FINDING', findingId: 'recovery' });
    const pending = h.operations.execute({ kind: 'preview' });
    h.dispatch({ type: 'TOGGLE_FINDING', findingId: 'recovery' });
    expect(await pending).toBe(true);
    expect(h.engine.preview).toHaveBeenCalledWith(['recovery']);
    expect(h.state().draftReport).toBeNull();
  });

  it('invalidates stale draft after confidentiality and preserves the final immutable archive', async () => {
    const h = harness();
    h.dispatch({ type: 'TOGGLE_FINDING', findingId: 'recovery' });
    expect(await h.operations.execute({ kind: 'preview' })).toBe(true);
    expect(h.state().draftReport?.report.headline).toEqual(['June Bell operated the panel.']);
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: { kind: 'accept', title: 'Accept?', message: '', okLabel: 'Accept' } });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(true);
    expect(h.state().notebook?.report?.headline).toEqual(['Confidential finding omitted.']);
    expect(h.state().draftReport).toBeNull();
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: fileModal });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(true);
    expect(isCaseClosed(h.state())).toBe(true);
    expect(h.state().archivedReport).toEqual(h.filed);
    expect(h.state().notebook?.report).toEqual(h.filed);
    expect(h.state().notebook?.protected).toBe(true);
    expect(h.dispatch({ type: 'REQUEST_CONFIRM', modal: { kind: 'accept', title: 'Accept?', message: '', okLabel: 'Accept' } })).toBe(false);
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(false);
    expect(await h.operations.execute({ kind: 'preview' })).toBe(false);
    expect(await h.operations.execute({ kind: 'save-sketch' })).toBe(false);
    expect(await h.operations.execute({ kind: 'retry' })).toBe(false);
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    expect(h.engine.file).toHaveBeenCalledTimes(1);
    expect(h.engine.accept).toHaveBeenCalledTimes(1);
    expect(h.engine.preview).toHaveBeenCalledTimes(1);
    expect(h.engine.search).not.toHaveBeenCalled();
    expect(h.engine.saveSketch).not.toHaveBeenCalled();
    expect(h.interview).not.toHaveBeenCalled();
    expect(h.dispatch({ type: 'NAVIGATE', route: 'evidence' })).toBe(true);
    expect(h.state().archivedReport).toEqual(h.filed);
    expect(h.engine.getNotebook.mock.calls.every((args: unknown[]) => args[1] === null)).toBe(true);
  });

  it('keeps a failed filing open, and new-case confirmation cannot invoke an engine mutation', async () => {
    const h = harness();
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: fileModal });
    h.engine.file.mockImplementationOnce(() => { throw new Error('Report cannot be filed'); });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(false);
    expect(isCaseClosed(h.state())).toBe(false);
    expect(h.state().archivedReport).toBeNull();
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(true);
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: fileModal });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(true);
    expect(canStartNewCase(h.state())).toBe(true);
    expect(h.dispatch({ type: 'REQUEST_CONFIRM', modal: { kind: 'new-case', title: 'Restart?', message: '', okLabel: 'Restart' } })).toBe(true);
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(false);
    expect(h.state().confirmModal?.kind).toBe('new-case');
    expect(h.dispatch({ type: 'CANCEL_CONFIRM' })).toBe(true);
    expect(h.engine.file).toHaveBeenCalledTimes(2);
    expect(isCaseClosed(h.state())).toBe(true);
  });

  it('maps only admitted recorded actions to distinct discovery, reply, board, error and filing cues', async () => {
    const h = harness();
    const cueNames = () => h.play.mock.calls.map(([cue]) => cue);
    expect(await h.operations.execute({ kind: 'interview', command: { ...ask, id: 'june' } })).toBe(false);
    expect(cueNames()).toEqual([]);

    const withDoor = sampleNotebook();
    withDoor.cards.push({ id: 'door', title: 'Door record', text: '18:42', facts: [] });
    h.engine.search.mockReturnValueOnce({ nextState: {}, addedIds: ['door'], addedTitles: ['Door record'], firstAddedId: 'door' });
    h.engine.getNotebook.mockReturnValueOnce(withDoor);
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(true);
    expect(h.state().lastDiscovery?.cards[0]?.id).toBe('door');
    expect(cueNames()).toEqual(['discover']);

    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(true);
    expect(cueNames().at(-1)).toBe('paper');
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(true);
    expect(cueNames().slice(-2)).toEqual(['send', 'reply']);
    h.dispatch({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'desk' });
    expect(await h.operations.execute({ kind: 'save-sketch' })).toBe(true);
    expect(h.engine.saveSketch).toHaveBeenCalledWith({ placements: expect.objectContaining({ '1842-arthur': 'desk' }), cards: [] });
    expect(h.state().toast?.text).toBe('Investigator sketch saved.');
    expect(cueNames().at(-1)).toBe('token');
    h.interview.mockRejectedValueOnce(new Error('Connection dropped'));
    expect(await h.operations.execute({ kind: 'interview', command: ask })).toBe(false);
    expect(cueNames().slice(-2)).toEqual(['send', 'error']);
    expect(h.state().toast?.type).toBe('error');
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: fileModal });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(true);
    expect(cueNames().at(-1)).toBe('stamp');
    expect(isCaseClosed(h.state())).toBe(true);
    expect(h.state().archivedReport?.filed).toBe(true);
  });

  it('preserves a distinct discovery cue across projection failure without repeating the search', async () => {
    const h = harness();
    const withDoor = sampleNotebook();
    withDoor.cards.push({ id: 'door', title: 'Door record', text: '18:42', facts: [] });
    h.engine.search.mockReturnValueOnce({ nextState: {}, addedIds: ['door'], addedTitles: ['Door record'], firstAddedId: 'door' });
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('projection failed'); });
    expect(await h.operations.execute({ kind: 'search', leadId: 'security' })).toBe(false);
    expect(h.play.mock.calls.map(([cue]) => cue)).toEqual(['error']);
    expect(h.state().notebookRefreshRequired).toBe(true);
    expect(h.state().lastDiscovery).toBeNull();
    h.engine.getNotebook.mockReturnValueOnce(withDoor);
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(true);
    expect(h.engine.search).toHaveBeenCalledTimes(1);
    expect(h.state().lastDiscovery?.cards[0]?.id).toBe('door');
    expect(h.play.mock.calls.map(([cue]) => cue)).toEqual(['error', 'discover']);
  });

  it('plays the filing stamp when refresh recovers its committed final record without repeating filing', async () => {
    const h = harness();
    h.dispatch({ type: 'REQUEST_CONFIRM', modal: fileModal });
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('projection failed'); });
    expect(await h.operations.execute({ kind: 'confirm' })).toBe(false);
    expect(h.play.mock.calls.map(([cue]) => cue)).toEqual(['error']);
    expect(isCaseClosed(h.state())).toBe(true);
    h.engine.getNotebook.mockImplementationOnce(() => { throw new Error('still unavailable'); });
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(false);
    expect(await h.operations.execute({ kind: 'refresh' })).toBe(true);
    expect(h.engine.file).toHaveBeenCalledTimes(1);
    expect(h.state().archivedReport).toEqual(h.filed);
    expect(h.play.mock.calls.map(([cue]) => cue)).toEqual(['error', 'error', 'stamp']);
  });

  it('runs identical game mutations and results with sound absent, failing synchronously, or rejecting asynchronously', async () => {
    async function run(audio: 'silent' | 'throw' | 'reject' | 'normal') {
      const h = harness();
      if (audio === 'silent') h.play.mockImplementation(() => {});
      if (audio === 'throw') h.play.mockImplementation(() => { throw new Error('No output device'); });
      if (audio === 'reject') h.play.mockImplementation(() => Promise.reject(new Error('A sound failed to decode')));
      const results: boolean[] = [];
      results.push(await h.operations.execute({ kind: 'interview', command: ask }));
      results.push(await h.operations.execute({ kind: 'search', leadId: 'security' }));
      h.engine.search.mockImplementationOnce(() => { throw new Error('Lead search failed'); });
      results.push(await h.operations.execute({ kind: 'search', leadId: 'security' }));
      h.dispatch({ type: 'REQUEST_CONFIRM', modal: fileModal });
      results.push(await h.operations.execute({ kind: 'confirm' }));
      return {
        results, state: h.state(), calls: [h.interview.mock.calls.length, h.engine.search.mock.calls.length, h.engine.file.mock.calls.length],
      };
    }
    const baseline = await run('normal');
    expect(baseline.results).toEqual([true, true, false, true]);
    expect(isCaseClosed(baseline.state)).toBe(true);
    expect(await run('silent')).toEqual(baseline);
    expect(await run('throw')).toEqual(baseline);
    expect(await run('reject')).toEqual(baseline);
  });

});
