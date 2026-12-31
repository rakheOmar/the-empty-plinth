import type { GameMachineState } from '@/state/game-machine';
import type { NavRoute, RenderMode } from '@/types/game';

export const TRACKING_CONSENT_KEY = 'empty-plinth:tracking-consent-v1';
export const TRACKING_LOG_KEY = 'empty-plinth:tracking-log-v1';

const MAX_RECORDED_EVENTS = 100;
const ALLOWED_QUERY_FLAGS = new Set(['render', 'minico']);

export type TrackingConsent = 'unset' | 'granted' | 'denied';

export interface OriginInfo {
  referrer: string;
  referrerHost: string;
  landingPath: string;
  queryFlags: string[];
  timezone: string;
  locale: string;
  viewport: { width: number; height: number };
}

export interface ProgressSnapshot {
  route: NavRoute;
  openLeads: number;
  evidenceCollected: number;
  witnessesUnlocked: number;
  interviewTurns: number;
  passesStarted: number;
  reportFiled: boolean;
}

export type TrackerEventType =
  | 'session_start'
  | 'startup_ready'
  | 'route_view'
  | 'progress_milestone'
  | 'case_filed';

export interface TrackerEvent {
  id: string;
  type: TrackerEventType;
  timestamp: string;
  sessionId: string;
  origin?: OriginInfo;
  payload: Record<string, string | number | boolean>;
}

export interface Tracker {
  getConsent(): TrackingConsent;
  setConsent(consent: Exclude<TrackingConsent, 'unset'>): void;
  getSessionId(): string;
  getRecordedEvents(): TrackerEvent[];
  trackStartupReady(details: {
    renderMode: RenderMode;
    minicoPhase: string;
    elapsedMs: number;
  }): void;
  trackRoute(route: NavRoute): void;
  trackProgress(snapshot: ProgressSnapshot): void;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function resolveDefaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isValidEndpoint(endpoint: string): boolean {
  if (!endpoint) return false;
  if (endpoint.startsWith('/') && !endpoint.startsWith('//')) return true;
  return endpoint.startsWith('http://') || endpoint.startsWith('https://');
}

function readPersistedEvents(storage: Pick<Storage, 'getItem'> | null): TrackerEvent[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(TRACKING_LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as TrackerEvent[]).slice(-MAX_RECORDED_EVENTS);
  } catch {
    return [];
  }
}

function persistEvents(storage: StorageLike | null, events: readonly TrackerEvent[]): void {
  if (!storage) return;
  try {
    storage.setItem(TRACKING_LOG_KEY, JSON.stringify(events.slice(-MAX_RECORDED_EVENTS)));
  } catch {
    // Ignore storage quota or security errors.
  }
}

function removePersistedEvents(storage: Pick<Storage, 'removeItem'> | null): void {
  if (!storage) return;
  try {
    storage.removeItem(TRACKING_LOG_KEY);
  } catch {
    // Ignore storage security errors.
  }
}

function defaultSend(endpoint: string, body: string): void {
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.sendBeacon === 'function' &&
    typeof Blob === 'function'
  ) {
    try {
      navigator.sendBeacon(endpoint, new Blob([body], { type: 'application/json' }));
      return;
    } catch {
      // Fall through to fetch fallback.
    }
  }

  if (typeof fetch === 'function') {
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  }
}

export function readTrackingConsent(storage?: Pick<Storage, 'getItem'> | null): TrackingConsent {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return 'unset';
  try {
    const value = target.getItem(TRACKING_CONSENT_KEY);
    if (value === 'granted' || value === 'denied') return value;
    return 'unset';
  } catch {
    return 'unset';
  }
}

export function writeTrackingConsent(
  consent: TrackingConsent,
  storage?: Pick<Storage, 'setItem' | 'removeItem'> | null,
): void {
  const target = storage === undefined ? resolveDefaultStorage() : storage;
  if (!target) return;
  try {
    if (consent === 'unset') {
      target.removeItem(TRACKING_CONSENT_KEY);
    } else {
      target.setItem(TRACKING_CONSENT_KEY, consent);
    }
  } catch {
    // Ignore storage quota or security errors.
  }
}

export function collectVisitorOrigin(): OriginInfo {
  const referrer =
    typeof document !== 'undefined' && typeof document.referrer === 'string'
      ? document.referrer
      : '';

  let referrerHost = '';
  if (referrer) {
    try {
      referrerHost = new URL(referrer).hostname;
    } catch {
      referrerHost = '';
    }
  }

  const landingPath =
    typeof window !== 'undefined' && window.location ? window.location.pathname : '';

  const queryFlagSet = new Set<string>();
  if (typeof window !== 'undefined' && window.location?.search) {
    try {
      const params = new URLSearchParams(window.location.search);
      for (const key of params.keys()) {
        if (ALLOWED_QUERY_FLAGS.has(key)) {
          queryFlagSet.add(key);
        }
      }
    } catch {
      // Ignore malformed query strings.
    }
  }

  let timezone = '';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    timezone = '';
  }

  const locale =
    typeof navigator !== 'undefined' && typeof navigator.language === 'string'
      ? navigator.language
      : '';

  const viewport = {
    width: typeof window !== 'undefined' ? window.innerWidth : 0,
    height: typeof window !== 'undefined' ? window.innerHeight : 0,
  };

  return {
    referrer,
    referrerHost,
    landingPath,
    queryFlags: Array.from(queryFlagSet),
    timezone,
    locale,
    viewport,
  };
}

export function computeProgressSnapshot(state: GameMachineState): ProgressSnapshot {
  const notebook = state.notebook;
  const transcript = notebook?.transcript;
  let interviewTurns = 0;
  if (transcript) {
    for (const turns of Object.values(transcript)) {
      if (Array.isArray(turns)) {
        interviewTurns += turns.length;
      }
    }
  }

  return {
    route: state.route,
    openLeads: notebook?.leads.length ?? 0,
    evidenceCollected: notebook?.cards.length ?? 0,
    witnessesUnlocked: notebook?.witnesses.filter((w) => w.available).length ?? 0,
    interviewTurns,
    passesStarted: notebook?.witnesses.filter((w) => w.pass > 1).length ?? 0,
    reportFiled: Boolean(notebook?.filed),
  };
}

export function createTracker(options?: {
  endpoint?: string;
  storage?: StorageLike | null;
  send?: (endpoint: string, body: string) => void;
  origin?: () => OriginInfo;
}): Tracker {
  const storage = options?.storage === undefined ? resolveDefaultStorage() : options.storage;
  const endpoint =
    options?.endpoint ?? (import.meta.env?.VITE_TRACKING_ENDPOINT?.trim() ?? '');
  const sendFn = options?.send ?? defaultSend;
  const getOrigin = options?.origin ?? collectVisitorOrigin;
  const sessionId = generateId();

  let consent: TrackingConsent = readTrackingConsent(storage);
  let events: TrackerEvent[] = consent === 'granted' ? readPersistedEvents(storage) : [];
  let sessionStarted = false;
  let lastRoutePayload: string | null = null;
  let lastProgressPayload: string | null = null;
  let caseFiledEmitted = false;

  const emit = (
    type: TrackerEventType,
    payload: Record<string, string | number | boolean>,
    origin?: OriginInfo,
  ): void => {
    if (consent !== 'granted') return;

    const event: TrackerEvent = {
      id: generateId(),
      type,
      timestamp: new Date().toISOString(),
      sessionId,
      ...(origin !== undefined ? { origin } : {}),
      payload,
    };

    events.push(event);
    if (events.length > MAX_RECORDED_EVENTS) {
      events = events.slice(-MAX_RECORDED_EVENTS);
    }

    persistEvents(storage, events);

    if (isValidEndpoint(endpoint)) {
      try {
        sendFn(endpoint, JSON.stringify(event));
      } catch {
        // Ignore transport errors.
      }
    }
  };

  return {
    getConsent(): TrackingConsent {
      return consent;
    },

    setConsent(next: Exclude<TrackingConsent, 'unset'>): void {
      consent = next;
      writeTrackingConsent(next, storage);

      if (next === 'denied') {
        events = [];
        lastRoutePayload = null;
        lastProgressPayload = null;
        caseFiledEmitted = false;
        removePersistedEvents(storage);
        return;
      }

      if (!sessionStarted) {
        sessionStarted = true;
        emit('session_start', {}, getOrigin());
      }
    },

    getSessionId(): string {
      return sessionId;
    },

    getRecordedEvents(): TrackerEvent[] {
      return events.slice();
    },

    trackStartupReady(details: {
      renderMode: RenderMode;
      minicoPhase: string;
      elapsedMs: number;
    }): void {
      if (consent !== 'granted') return;
      emit('startup_ready', {
        renderMode: details.renderMode,
        minicoPhase: details.minicoPhase,
        elapsedMs: details.elapsedMs,
      });
    },

    trackRoute(route: NavRoute): void {
      if (consent !== 'granted') return;
      const payload = { route };
      const signature = JSON.stringify(payload);
      if (signature === lastRoutePayload) return;
      lastRoutePayload = signature;
      emit('route_view', payload);
    },

    trackProgress(snapshot: ProgressSnapshot): void {
      if (consent !== 'granted') return;
      const payload: Record<string, string | number | boolean> = {
        route: snapshot.route,
        openLeads: snapshot.openLeads,
        evidenceCollected: snapshot.evidenceCollected,
        witnessesUnlocked: snapshot.witnessesUnlocked,
        interviewTurns: snapshot.interviewTurns,
        passesStarted: snapshot.passesStarted,
        reportFiled: snapshot.reportFiled,
      };
      const signature = JSON.stringify(payload);
      if (signature !== lastProgressPayload) {
        lastProgressPayload = signature;
        emit('progress_milestone', payload);
      }

      if (snapshot.reportFiled && !caseFiledEmitted) {
        caseFiledEmitted = true;
        emit('case_filed', { ...payload });
      }
    },
  };
}
