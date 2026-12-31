import { describe, expect, it } from 'vitest';
import {
  canFileReport,
  canStartNewCase,
  canRetryCaseSave,
  SAVE_RETRY_FAILED_MESSAGE,
  isCaseClosed,
  canRetryInterview,
  canSendInterview,
  createInitialState,
  gameReducer,
  selectActiveMood,
  selectModelDisplay,
  selectSeatedWitness,
} from '@/state/game-machine';
import { sampleNotebook } from './notebook-fixture';

describe('gameReducer finite state machine', () => {
  it('offers storage-only retry even for a filed case, preserves the report, and announces successful recovery', () => {
    const ready = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook: { ...sampleNotebook(), filed: true } });
    const unavailable = { kind: 'unavailable' as const, message: 'Saving interrupted' };
    const terminal = gameReducer(ready, { type: 'SET_SAVE_STATUS', status: unavailable });
    expect(canRetryCaseSave(terminal)).toBe(false);
    const recoverable = gameReducer(terminal, { type: 'SET_SAVE_STATUS', status: { ...unavailable, retryable: true } });
    expect(recoverable).not.toBe(terminal);
    expect(isCaseClosed(recoverable)).toBe(true);
    expect(canRetryCaseSave(recoverable)).toBe(true);
    expect(canRetryCaseSave({ ...recoverable, engineLifecycle: 'booting' })).toBe(false);
    expect(canRetryCaseSave({ ...recoverable, asyncStatus: 'interviewing' })).toBe(false);
    const pending = gameReducer(recoverable, { type: 'REQUEST_CONFIRM', modal: { kind: 'new-case', title: 'Start?', message: 'Discard?', okLabel: 'Start' } });
    expect(canRetryCaseSave(pending)).toBe(false);
    const failedRetry = gameReducer(recoverable, { type: 'SET_TOAST', toast: { type: 'error', text: SAVE_RETRY_FAILED_MESSAGE } });
    expect(failedRetry.toast?.text).toBe(SAVE_RETRY_FAILED_MESSAGE);
    const saved = gameReducer(failedRetry, { type: 'SET_SAVE_STATUS', status: { kind: 'saved', message: 'Saved locally' } });
    expect(saved.toast).toBeNull();
    expect(isCaseClosed(saved)).toBe(true);
    expect(saved.notebook).toBe(recoverable.notebook);
    expect(saved.route).toBe(recoverable.route);
    expect(saved.announcement).toBe('Saved locally.');
    expect(canRetryCaseSave(saved)).toBe(false);
    const conflict = gameReducer(failedRetry, { type: 'SET_SAVE_STATUS', status: { kind: 'conflict', message: 'Changed' } });
    expect(conflict.toast).toBeNull();
    expect(canRetryCaseSave(conflict)).toBe(false);
    expect(gameReducer({ ...recoverable, toast: { type: 'info', text: 'Filed report' } }, { type: 'SET_SAVE_STATUS', status: { kind: 'saved', message: 'Saved locally' } }).toast?.text).toBe('Filed report');
  });

  it('reopens the collapsed notebook when deliberate route navigation requests panel focus', () => {
    const initial = createInitialState(false, 'static');
    const collapsed = gameReducer(initial, { type: 'SET_PANEL_LAYOUT', layout: 'collapsed' });

    const opened = gameReducer(collapsed, { type: 'NAVIGATE', route: 'evidence', resetScroll: true });
    expect(opened.route).toBe('evidence');
    expect(opened.panelLayout).toBe('open');
    expect(opened.scrollResetToken).toBe(collapsed.scrollResetToken + 1);

    const sameRoute = gameReducer(collapsed, { type: 'NAVIGATE', route: collapsed.route, resetScroll: true });
    expect(sameRoute.panelLayout).toBe('open');

    const passive = gameReducer(collapsed, { type: 'NAVIGATE', route: 'leads', resetScroll: false });
    expect(passive.route).toBe('leads');
    expect(passive.panelLayout).toBe('collapsed');

    const expanded = gameReducer(initial, { type: 'SET_PANEL_LAYOUT', layout: 'sheet_expanded' });
    const expandedNavigation = gameReducer(expanded, { type: 'NAVIGATE', route: 'board', resetScroll: true });
    expect(expandedNavigation.panelLayout).toBe('sheet_expanded');
  });

  it('returns to the desk without reopening a deliberately collapsed notebook on Escape', () => {
    const initial = createInitialState(false, 'static');
    const evidence = gameReducer(initial, { type: 'NAVIGATE', route: 'evidence', resetScroll: true });
    const collapsed = gameReducer(evidence, { type: 'SET_PANEL_LAYOUT', layout: 'collapsed' });
    const returned = gameReducer(collapsed, { type: 'ESCAPE_PRESSED' });

    expect(returned.route).toBe('establishing');
    expect(returned.panelLayout).toBe('collapsed');
    expect(returned.scrollResetToken).toBe(collapsed.scrollResetToken + 1);

    const expanded = gameReducer(evidence, { type: 'SET_PANEL_LAYOUT', layout: 'sheet_expanded' });
    const expandedReturn = gameReducer(expanded, { type: 'ESCAPE_PRESSED' });
    expect(expandedReturn.route).toBe('establishing');
    expect(expandedReturn.panelLayout).toBe('sheet_expanded');
  });

  it('announces the recorded witness response instead of stale draft-ready text', () => {
    const notebook = sampleNotebook();
    const ready = gameReducer(createInitialState(false, 'static'), { type: 'ENGINE_READY', notebook });
    const prepared = { ...ready, announcement: 'Question prepared. Review or edit the draft before sending.', asyncStatus: 'interviewing' as const, activeOperationId: 91 };
    const completed = gameReducer(prepared, { type: 'OP_SUCCEEDED', id: 91, notebook, toast: null });
    expect(completed.announcement).toBe('Witness response recorded.');
    expect(completed.asyncStatus).toBe('idle');
  });
  it('preserves the renderer reason while showing a recoverable still and clears it on live recovery', () => {
    const failed = gameReducer(createInitialState(), {
      type: 'SET_RENDER_MODE', mode: 'static', reason: 'Room loading timed out',
    });
    expect(failed.renderMode).toBe('static');
    expect(failed.renderReason).toBe('Room loading timed out');
    const recovered = gameReducer(failed, { type: 'SET_RENDER_MODE', mode: '3d', reason: '3D ready' });
    expect(recovered.renderMode).toBe('3d');
    expect(recovered.renderReason).toBe('3D ready');
  });
  it('clears only the exact current interview attachments, without losing the draft or retry', () => {
    const notebook = sampleNotebook();
    let state = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
    state = gameReducer(state, { type: 'NAVIGATE', route: 'witness' });
    state = gameReducer(state, { type: 'PIN_CARDS', cardIds: ['accession'] });
    state = gameReducer(state, { type: 'SET_QUESTION', question: 'Where was the box?' });
    state = { ...state, lastInterview: { command: { mode: 'ask', id: 'arthur', stance: 'press', show: ['accession'], slot: '', question: 'Earlier question' }, status: 'failed', retried: false } };
    const event = { type: 'CLEAR_PINS', witnessId: 'arthur', expectedIds: ['accession'] } as const;
    expect(gameReducer({ ...state, route: 'board' }, event).pinned).toBe(state.pinned);
    const busy = { ...state, asyncStatus: 'interviewing' as const };
    expect(gameReducer(busy, event)).toBe(busy);
    const closed = { ...state, notebook: { ...notebook, filed: true } };
    expect(gameReducer(closed, event)).toBe(closed);
    const switched = gameReducer(state, { type: 'SELECT_WITNESS', witnessId: 'sato' });
    expect(gameReducer(switched, event)).toBe(switched);
    expect(gameReducer(state, { ...event, expectedIds: [] })).toBe(state);
    const next = gameReducer(state, event);
    expect(next).toEqual({ ...state, pinned: [], announcement: 'Attachments cleared. Your question and collected evidence are unchanged.' });
    expect(next.notebook).toBe(state.notebook);
    expect(next.lastInterview).toBe(state.lastInterview);
    expect(gameReducer(next, { ...event, expectedIds: [] })).toBe(next);
  });

  it('blocks async actions while booting and transitions cleanly to ready', () => {
    let s = createInitialState(false, 'static');
    expect(s.engineLifecycle).toBe('booting');
    expect(s.asyncStatus).toBe('idle');
    expect(gameReducer(s, { type: 'START_OPERATION', id: 1, request: { kind: 'search', leadId: 'security' } })).toBe(s);

    const nb = sampleNotebook();
    s = gameReducer(s, { type: 'ENGINE_READY', notebook: nb });
    expect(s.engineLifecycle).toBe('ready');
    expect(s.notebook?.title).toBe('The Empty Plinth');
  });

  it('guards finding selection, locked witnesses, and filing confirmation', () => {
    let s = gameReducer(createInitialState(false, 'static'), {
      type: 'ENGINE_READY',
      notebook: sampleNotebook(),
    });

    expect(canFileReport(s)).toBe(false);
    expect(
      gameReducer(s, {
        type: 'REQUEST_CONFIRM',
        modal: { kind: 'file', findings: [], title: 'File?', message: 'Msg', okLabel: 'File' },
      }),
    ).toBe(s);
    expect(gameReducer(s, { type: 'TOGGLE_FINDING', findingId: 'door' })).toBe(s);
    expect(gameReducer(s, { type: 'SELECT_WITNESS', witnessId: 'june' })).toBe(s);

    s = gameReducer(s, { type: 'TOGGLE_FINDING', findingId: 'recovery' });
    expect(canFileReport(s)).toBe(true);
    s = gameReducer(s, {
      type: 'REQUEST_CONFIRM',
      modal: { kind: 'file', findings: ['recovery'], title: 'File?', message: 'Msg', okLabel: 'File' },
    });
    expect(s.asyncStatus).toBe('confirming');
    expect(gameReducer(s, { type: 'START_OPERATION', id: 1, request: { kind: 'search', leadId: 'security' } })).toBe(s);
    expect(
      gameReducer(s, {
        type: 'REQUEST_CONFIRM',
        modal: { kind: 'accept', title: 'Accept?', message: 'Msg', okLabel: 'Accept' },
      }),
    ).toBe(s);

    // Escape is deferred while Radix Dialog owns the confirmation modal
    s = gameReducer(s, { type: 'NAVIGATE', route: 'report' });
    expect(s.route).toBe('report');
    expect(gameReducer(s, { type: 'ESCAPE_PRESSED' })).toBe(s);

    s = gameReducer(s, { type: 'CANCEL_CONFIRM' });
    expect(s.asyncStatus).toBe('idle');
    expect(s.confirmModal).toBeNull();
    expect(gameReducer(s, { type: 'CANCEL_CONFIRM' })).toBe(s);

    s = gameReducer(s, {
      type: 'REQUEST_CONFIRM',
      modal: { kind: 'file', findings: ['recovery'], title: 'File?', message: 'Msg', okLabel: 'File' },
    });
    s = gameReducer(s, { type: 'START_OPERATION', id: 1, request: { kind: 'confirm' } });
    expect(s.asyncStatus).toBe('filing');
    expect(s.confirmModal).toBeNull();
    s = gameReducer(s, {
      type: 'OP_SUCCEEDED',
      id: 1,
      notebook: { ...sampleNotebook(), filed: true },
      archivedReport: { filed: true, headline: ['Verified recovery'] },
      toast: { type: 'ok', text: 'Report filed.' },
    });
    expect(s.asyncStatus).toBe('idle');
    expect(s.toast?.text).toBe('Report filed.');
    expect(isCaseClosed(s)).toBe(true);
    expect(canFileReport(s)).toBe(false);
    expect(canSendInterview(s)).toBe(false);
    expect(canStartNewCase(s)).toBe(true);
    expect(s.selectedFindings).toEqual([]);
    expect(gameReducer(s, { type: 'TOGGLE_FINDING', findingId: 'recovery' })).toBe(s);
    expect(gameReducer(s, { type: 'SET_QUESTION', question: 'Stale question' })).toBe(s);
    expect(gameReducer(s, { type: 'SET_DRAFT_SLOT', slot: '1844-arthur', value: 'desk' })).toBe(s);
    expect(gameReducer(s, { type: 'PIN_CARDS', cardIds: ['accession'] })).toBe(s);
    expect(gameReducer(s, { type: 'REQUEST_CONFIRM', modal: { kind: 'accept', title: 'Accept?', message: '', okLabel: 'Yes' } })).toBe(s);
    expect(gameReducer(s, { type: 'START_OPERATION', id: 2, request: { kind: 'preview' } })).toBe(s);
    const review = gameReducer(s, { type: 'NAVIGATE', route: 'evidence' });
    expect(review.route).toBe('evidence');
    expect(isCaseClosed(review)).toBe(true);
    expect(review.archivedReport).toEqual(s.archivedReport);
  });

  it('prevents blank/concurrent interviews and allows exactly one manual retry', () => {
    let s = gameReducer(createInitialState(false, 'static'), {
      type: 'ENGINE_READY',
      notebook: sampleNotebook(),
    });
    s = gameReducer(s, { type: 'NAVIGATE', route: 'witness' });
    expect(canSendInterview(s)).toBe(false);

    s = gameReducer(s, { type: 'SET_QUESTION', question: 'Hello' });
    expect(canSendInterview(s)).toBe(true);

    const cmd = { mode: 'ask' as const, id: 'arthur' as const, stance: 'press' as const, show: [], question: 'Hello', slot: '' as const };
    s = gameReducer(s, { type: 'START_OPERATION', id: 1, request: { kind: 'interview', command: cmd } });
    expect(s.asyncStatus).toBe('interviewing');
    expect(selectModelDisplay(s)).toEqual({ health: 'busy', message: 'Thinking…' });
    expect(gameReducer(s, { type: 'START_OPERATION', id: 1, request: { kind: 'interview', command: cmd } })).toBe(s);

    s = gameReducer(s, { type: 'OP_FAILED', id: 1, error: 'timeout', retryableInterview: true, modelOffline: true });
    expect(s.modelHealth).toBe('offline');
    expect(canRetryInterview(s)).toBe(true);

    s = gameReducer(s, { type: 'START_OPERATION', id: 2, request: { kind: 'retry' } });
    expect(s.asyncStatus).toBe('interviewing');
    expect(s.lastInterview?.retried).toBe(true);

    s = gameReducer(s, { type: 'OP_FAILED', id: 2, error: 'still offline', retryableInterview: true, modelOffline: true });
    expect(canRetryInterview(s)).toBe(false);
    expect(gameReducer(s, { type: 'START_OPERATION', id: 2, request: { kind: 'retry' } })).toBe(s);
  });

  it('accepts cancellation only for its active running interview and preserves the current notebook and draft', () => {
    const notebook = sampleNotebook();
    let s = gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
    s = gameReducer(s, { type: 'SET_QUESTION', question: 'Hello' });
    s = gameReducer(s, { type: 'START_OPERATION', id: 7, request: { kind: 'interview', command: { mode: 'ask', id: 'arthur', stance: 'press', show: [], question: 'Hello', slot: '' } } });
    expect(gameReducer(s, { type: 'OP_CANCELLED', id: 6 })).toBe(s);
    const cancelled = gameReducer(s, { type: 'OP_CANCELLED', id: 7 });
    expect(cancelled.questionRevision).toBe(s.questionRevision);
    expect(cancelled.question).toBe(s.question);
    expect(cancelled.notebook).toBe(s.notebook);
    expect(cancelled.modelHealth).toBe(s.modelHealth);
    expect(cancelled.toast?.type).toBe('info');
    expect(gameReducer(cancelled, { type: 'OP_SUCCEEDED', id: 7, notebook: sampleNotebook() })).toBe(cancelled);
    const searching = gameReducer(cancelled, { type: 'START_OPERATION', id: 8, request: { kind: 'search', leadId: 'security' } });
    expect(gameReducer(searching, { type: 'OP_CANCELLED', id: 8 })).toBe(searching);
  });

  it('handles Escape layering and clamps modes/mood when switching witnesses', () => {
    let s = gameReducer(createInitialState(false, 'static'), {
      type: 'ENGINE_READY',
      notebook: sampleNotebook(),
    });
    s = gameReducer(s, { type: 'NAVIGATE', route: 'witness' });
    s = gameReducer(s, { type: 'SET_PIN_OPEN', open: true });

    s = gameReducer(s, { type: 'ESCAPE_PRESSED' });
    expect(s.pinOpen).toBe(false);
    expect(s.route).toBe('witness');

    s = gameReducer(s, { type: 'ESCAPE_PRESSED' });
    expect(s.route).toBe('establishing');

    s = gameReducer(s, { type: 'SET_MODE', mode: 'confront' });
    s = gameReducer(s, { type: 'SELECT_WITNESS', witnessId: 'sato' });
    expect(s.mode).toBe('ask');
    expect(selectSeatedWitness(s)).toBe('sato');
    expect(selectActiveMood(s)).toBe('guarded');

    s = gameReducer(s, { type: 'SET_STANCE', stance: 'reassure' });
    expect(selectActiveMood(s)).toBe('polite');
  });

  it('steps through and skips the cold-open sequence cleanly', () => {
    let s = createInitialState(false, 'static');
    expect(s.introStep).toBe(0);

    s = gameReducer(s, { type: 'INTRO_NEXT' });
    expect(s.introStep).toBe(1);

    s = gameReducer(s, { type: 'INTRO_NEXT' });
    expect(s.introStep).toBe(2);

    s = gameReducer(s, { type: 'INTRO_NEXT' });
    expect(s.introStep).toBeNull();

    let skipped = createInitialState(false, 'static');
    skipped = gameReducer(skipped, { type: 'INTRO_SKIP' });
    expect(skipped.introStep).toBeNull();

    let viaNav = createInitialState(false, 'static');
    viaNav = gameReducer(viaNav, { type: 'NAVIGATE', route: 'leads' });
    expect(viaNav.introStep).toBeNull();
  });
});
