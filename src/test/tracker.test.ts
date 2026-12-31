import { describe, expect, it, vi } from 'vitest';
import {
  TRACKING_CONSENT_KEY,
  TRACKING_LOG_KEY,
  computeProgressSnapshot,
  createTracker,
  readTrackingConsent,
  writeTrackingConsent,
  type OriginInfo,
} from '@/lib/tracker';
import { createInitialState } from '@/state/game-machine';
import { sampleNotebook } from '@/test/notebook-fixture';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: vi.fn((key: string) => map.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      map.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      map.delete(key);
    }),
  };
}

const sampleOrigin: OriginInfo = {
  referrer: 'https://example.org/story',
  referrerHost: 'example.org',
  landingPath: '/',
  queryFlags: ['render'],
  timezone: 'UTC',
  locale: 'en-US',
  viewport: { width: 1280, height: 720 },
};

describe('tracking consent helpers', () => {
  it('reads unset, granted, and denied states and removes key on unset', () => {
    const storage = createMemoryStorage();
    expect(readTrackingConsent(storage)).toBe('unset');

    writeTrackingConsent('granted', storage);
    expect(storage.map.get(TRACKING_CONSENT_KEY)).toBe('granted');
    expect(readTrackingConsent(storage)).toBe('granted');

    writeTrackingConsent('denied', storage);
    expect(storage.map.get(TRACKING_CONSENT_KEY)).toBe('denied');
    expect(readTrackingConsent(storage)).toBe('denied');

    writeTrackingConsent('unset', storage);
    expect(storage.map.has(TRACKING_CONSENT_KEY)).toBe(false);
    expect(readTrackingConsent(storage)).toBe('unset');
  });
});

describe('createTracker', () => {
  it('stores and sends nothing when consent is unset or denied', () => {
    const storage = createMemoryStorage();
    const send = vi.fn();
    const tracker = createTracker({
      endpoint: 'https://telemetry.example.com/collect',
      storage,
      send,
      origin: () => sampleOrigin,
    });

    expect(tracker.getConsent()).toBe('unset');
    tracker.trackStartupReady({ renderMode: '3d', minicoPhase: 'ready', elapsedMs: 120 });
    tracker.trackRoute('leads');
    tracker.trackProgress({
      route: 'leads',
      openLeads: 1,
      evidenceCollected: 1,
      witnessesUnlocked: 2,
      interviewTurns: 0,
      passesStarted: 0,
      reportFiled: false,
    });

    expect(tracker.getRecordedEvents()).toEqual([]);
    expect(storage.map.has(TRACKING_LOG_KEY)).toBe(false);
    expect(send).not.toHaveBeenCalled();

    tracker.setConsent('denied');
    tracker.trackRoute('evidence');
    expect(tracker.getConsent()).toBe('denied');
    expect(tracker.getRecordedEvents()).toEqual([]);
    expect(storage.map.has(TRACKING_LOG_KEY)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('emits session_start with origin on grant and clears log when revoked', () => {
    const storage = createMemoryStorage();
    const send = vi.fn();
    const tracker = createTracker({
      endpoint: 'https://telemetry.example.com/collect',
      storage,
      send,
      origin: () => sampleOrigin,
    });

    tracker.setConsent('granted');
    expect(storage.map.get(TRACKING_CONSENT_KEY)).toBe('granted');
    const events = tracker.getRecordedEvents();
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('session_start');
    expect(events[0].sessionId).toBe(tracker.getSessionId());
    expect(events[0].origin).toEqual(sampleOrigin);
    expect(send).toHaveBeenCalledTimes(1);

    tracker.setConsent('granted');
    expect(tracker.getRecordedEvents()).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(1);

    tracker.setConsent('denied');
    expect(storage.map.get(TRACKING_CONSENT_KEY)).toBe('denied');
    expect(storage.map.has(TRACKING_LOG_KEY)).toBe(false);
    expect(tracker.getRecordedEvents()).toEqual([]);
  });

  it('deduplicates consecutive route and progress payloads and emits case_filed once', () => {
    const storage = createMemoryStorage();
    const tracker = createTracker({
      endpoint: '',
      storage,
      origin: () => sampleOrigin,
    });

    tracker.setConsent('granted');
    tracker.trackRoute('leads');
    tracker.trackRoute('leads');
    tracker.trackRoute('evidence');
    tracker.trackRoute('leads');

    const baseProgress = {
      route: 'leads' as const,
      openLeads: 1,
      evidenceCollected: 2,
      witnessesUnlocked: 2,
      interviewTurns: 3,
      passesStarted: 1,
      reportFiled: false,
    };
    tracker.trackProgress(baseProgress);
    tracker.trackProgress({ ...baseProgress });
    tracker.trackProgress({ ...baseProgress, reportFiled: true });
    tracker.trackProgress({ ...baseProgress, evidenceCollected: 3, reportFiled: true });

    const types = tracker.getRecordedEvents().map((event) => event.type);
    expect(types).toEqual([
      'session_start',
      'route_view',
      'route_view',
      'route_view',
      'progress_milestone',
      'progress_milestone',
      'case_filed',
      'progress_milestone',
    ]);
  });

  it('allows same-origin relative /track and blocks protocol-relative URLs', () => {
    const sent: string[] = [];
    const relative = createTracker({
      endpoint: '/track',
      storage: createMemoryStorage(),
      send: (url) => sent.push(url),
      origin: () => sampleOrigin,
    });
    relative.setConsent('granted');
    expect(sent).toEqual(['/track']);

    const blocked: string[] = [];
    const unsafe = createTracker({
      endpoint: '//evil.example/track',
      storage: createMemoryStorage(),
      send: (url) => blocked.push(url),
      origin: () => sampleOrigin,
    });
    unsafe.setConsent('granted');
    expect(blocked).toEqual([]);
  });

  it('only sends to valid http/https or same-origin relative endpoints and caps persisted events at 100', () => {
    const storage = createMemoryStorage();
    const send = vi.fn();

    const nonHttp = createTracker({
      endpoint: 'javascript:alert(1)',
      storage,
      send,
      origin: () => sampleOrigin,
    });
    nonHttp.setConsent('granted');
    nonHttp.trackRoute('board');
    expect(send).not.toHaveBeenCalled();

    const storage2 = createMemoryStorage();
    const httpSend = vi.fn();
    const http = createTracker({
      endpoint: 'http://localhost:8787/events',
      storage: storage2,
      send: httpSend,
      origin: () => sampleOrigin,
    });
    http.setConsent('granted');
    for (let i = 0; i < 120; i += 1) {
      http.trackRoute(i % 2 === 0 ? 'leads' : 'evidence');
    }

    expect(http.getRecordedEvents()).toHaveLength(100);
    const stored = JSON.parse(storage2.map.get(TRACKING_LOG_KEY) ?? '[]') as unknown[];
    expect(stored).toHaveLength(100);
    expect(httpSend).toHaveBeenCalledTimes(121);
  });
});

describe('computeProgressSnapshot', () => {
  it('derives progress metrics from GameMachineState', () => {
    const state = createInitialState();
    const notebook = sampleNotebook();
    notebook.leads = [
      { id: 'l1', title: 'Lead 1' },
      { id: 'l2', title: 'Lead 2' },
    ];
    notebook.cards = [
      { id: 'c1', title: 'Card 1', text: 'A', facts: [] },
      { id: 'c2', title: 'Card 2', text: 'B', facts: [] },
      { id: 'c3', title: 'Card 3', text: 'C', facts: [] },
    ];
    notebook.witnesses[0].pass = 2;
    notebook.witnesses[1].available = true;
    notebook.transcript.arthur = [
      { witness: 'arthur', pass: 1, shown: [], board: {} },
      { witness: 'arthur', pass: 2, shown: [], board: {} },
    ];
    notebook.transcript.sato = [{ witness: 'sato', pass: 1, shown: [], board: {} }];
    notebook.filed = true;

    state.route = 'report';
    state.notebook = notebook;

    expect(computeProgressSnapshot(state)).toEqual({
      route: 'report',
      openLeads: 2,
      evidenceCollected: 3,
      witnessesUnlocked: 3,
      interviewTurns: 3,
      passesStarted: 1,
      reportFiled: true,
    });
  });
});
