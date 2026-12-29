import { describe, expect, it } from 'vitest';
import {
  canFileReport,
  canRetryInterview,
  canSendInterview,
  createInitialState,
  gameReducer,
  selectActiveMood,
  selectModelDisplay,
  selectSeatedWitness,
} from '@/state/game-machine';
import type { Notebook } from '@/types/game';

function sampleNotebook(): Notebook {
  return {
    title: 'The Empty Plinth',
    opening: 'Opening text.',
    leads: [{ id: 'security', title: 'Check door records' }],
    cards: [{ id: 'accession', title: 'Accession card', text: 'TC-1976', facts: [] }],
    witnesses: [
      {
        id: 'arthur',
        title: 'Arthur Bell',
        available: true,
        modes: ['ask', 'reconstruct', 'confront', 'question'],
        pass: 1,
        canRewind: false,
        signed: false,
      },
      {
        id: 'june',
        title: 'June Bell',
        available: false,
        modes: ['ask', 'question'],
        pass: 1,
        canRewind: false,
        signed: false,
      },
      {
        id: 'sato',
        title: 'Mina Sato',
        available: true,
        modes: ['ask', 'question'],
        pass: 1,
        canRewind: false,
        signed: false,
      },
    ],
    board: {},
    slotOptions: {
      '1842-arthur': ['unknown'],
      '1842-carton': ['unknown'],
      '1842-operator': ['unknown'],
      '1844-arthur': ['unknown'],
      '1844-carton': ['unknown'],
      '1844-operator': ['unknown'],
      '1846-arthur': ['unknown'],
      '1846-carton': ['unknown'],
      '1846-operator': ['unknown'],
    },
    passes: [],
    transcript: { arthur: [], june: [], sato: [] },
    timeline: [],
    findings: [
      {
        id: 'recovery',
        title: 'Recovered',
        proof: 'physically verified',
        available: true,
        blocked: false,
        status: 'physically verified',
      },
      {
        id: 'door',
        title: 'Door',
        proof: 'documented',
        available: false,
        blocked: false,
        status: 'Open',
      },
    ],
    pass: 1,
    canRewind: false,
    hasReconstruction: false,
    offered: false,
    protected: false,
    signed: [],
    tips: [],
    filed: false,
    report: null,
  };
}

describe('gameReducer finite state machine', () => {
  it('blocks async actions while booting and transitions cleanly to ready', () => {
    let s = createInitialState(false, 'static');
    expect(s.engineLifecycle).toBe('booting');
    expect(s.asyncStatus).toBe('idle');
    expect(gameReducer(s, { type: 'START_SEARCH' })).toBe(s);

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
    expect(gameReducer(s, { type: 'START_SEARCH' })).toBe(s);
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
    s = gameReducer(s, { type: 'BEGIN_CONFIRM_ACTION' });
    expect(s.asyncStatus).toBe('filing');
    expect(s.confirmModal).toBeNull();
    s = gameReducer(s, {
      type: 'OP_SUCCEEDED',
      notebook: sampleNotebook(),
      toast: { type: 'ok', text: 'Report filed.' },
    });
    expect(s.asyncStatus).toBe('idle');
    expect(s.toast?.text).toBe('Report filed.');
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
    s = gameReducer(s, { type: 'START_INTERVIEW', command: cmd });
    expect(s.asyncStatus).toBe('interviewing');
    expect(selectModelDisplay(s)).toEqual({ health: 'busy', message: 'Thinking…' });
    expect(gameReducer(s, { type: 'START_INTERVIEW', command: cmd })).toBe(s);

    s = gameReducer(s, { type: 'OP_FAILED', error: 'timeout', modelOffline: true });
    expect(s.modelHealth).toBe('offline');
    expect(canRetryInterview(s)).toBe(true);

    s = gameReducer(s, { type: 'RETRY_INTERVIEW' });
    expect(s.asyncStatus).toBe('interviewing');
    expect(s.lastInterview?.retried).toBe(true);

    s = gameReducer(s, { type: 'OP_FAILED', error: 'still offline', modelOffline: true });
    expect(canRetryInterview(s)).toBe(false);
    expect(gameReducer(s, { type: 'RETRY_INTERVIEW' })).toBe(s);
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
