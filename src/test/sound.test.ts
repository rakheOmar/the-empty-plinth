import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSound } from '@/lib/sound';

type Connection = ReturnType<typeof vi.fn<(target: object) => object>>;
type FakeSource = {
  buffer: { duration: number } | null;
  loop: boolean;
  loopEnd: number;
  connect: Connection;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
  startedWith: Array<{ duration: number | undefined; connected: boolean }>;
};

const sources: FakeSource[] = [];
const gains: Array<{ gain: { value: number; setValueAtTime: ReturnType<typeof vi.fn>; linearRampToValueAtTime: ReturnType<typeof vi.fn>; cancelScheduledValues: ReturnType<typeof vi.fn> }; connect: Connection; disconnect: ReturnType<typeof vi.fn> }> = [];
const destinations = new Set<object>();
const decode = vi.fn(async () => ({ duration: 20 }));
const close = vi.fn(async () => {});
const resume = vi.fn(async () => {});
const fetchAudio = vi.fn(async (_url: string, _options?: RequestInit) => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
const storage = new Map<string, string>();
let events: EventTarget;
let page: EventTarget & { visibilityState: 'visible' | 'hidden' };

class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  constructor() { destinations.add(this.destination); }
  decodeAudioData = decode;
  close = close;
  resume = resume;
  createBufferSource() {
    const src: FakeSource = {
      buffer: null,
      loop: false,
      loopEnd: 0,
      connect: vi.fn((target: object) => target),
      start: vi.fn(() => {
        src.startedWith.push({ duration: src.buffer?.duration, connected: connectsToDestination(src) });
      }),
      stop: vi.fn(),
      disconnect: vi.fn(),
      onended: null,
      startedWith: [],
    };
    sources.push(src);
    return src;
  }
  createGain() {
    const value = {
      gain: { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() },
      connect: vi.fn((target: object) => target),
      disconnect: vi.fn(),
    };
    gains.push(value);
    return value;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  sources.length = 0;
  gains.length = 0;
  destinations.clear();
  storage.clear();
  resume.mockReset().mockResolvedValue(undefined);
  close.mockReset().mockResolvedValue(undefined);
  fetchAudio.mockReset().mockImplementation(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
  decode.mockReset().mockImplementation(async () => ({ duration: 20 }));
  events = Object.assign(new EventTarget(), { AudioContext: FakeAudioContext, setTimeout, clearTimeout });
  vi.stubGlobal('window', events);
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' as const }) as typeof page;
  vi.stubGlobal('document', page);
  vi.stubGlobal('performance', { now: () => Date.now() });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', fetchAudio);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function gesture() {
  events.dispatchEvent(new Event('pointerdown'));
}

const settle = () => vi.advanceTimersByTimeAsync(1);

function requested() {
  return fetchAudio.mock.calls.map(([url]) => url);
}

function connectsToDestination(node: object, seen = new Set<object>()): boolean {
  if (destinations.has(node)) return true;
  if (seen.has(node)) return false;
  seen.add(node);
  const connection = (node as { connect?: Connection }).connect;
  return connection?.mock.calls.some(([target]) => connectsToDestination(target, seen)) ?? false;
}

function expectStartedAndConnected(expectedCount: number) {
  expect(sources).toHaveLength(expectedCount);
  for (const source of sources) {
    expect(source.start).toHaveBeenCalledTimes(1);
    expect(source.startedWith).toHaveLength(1);
    expect(source.startedWith[0].duration).toBeGreaterThan(0);
    expect(source.startedWith[0].connected).toBe(true);
  }
}

describe('lazy Web Audio delivery', () => {
  it('does not fetch before a gesture or load unrelated cues; deduplicates concurrent plays', async () => {
    const engine = createSound();
    await engine.play('hover');
    expect(requested()).toEqual([]);
    expect(sources).toHaveLength(0);
    gesture();
    await Promise.all(Array.from({ length: 100 }, () => engine.play('paper')));
    await settle();
    expect(requested()).toEqual(['/audio/paper.mp3', '/audio/ambience.mp3']);
    expect(sources.filter((src) => !src.loop)).toHaveLength(1);
    expectStartedAndConnected(2);
    await Promise.all(Array.from({ length: 100 }, () => engine.play('paper')));
    expect(sources.filter((src) => !src.loop)).toHaveLength(1);
    const first = sources.find((src) => !src.loop)!;
    first.onended?.();
    await vi.advanceTimersByTimeAsync(120);
    await engine.play('paper');
    expect(sources.filter((src) => !src.loop)).toHaveLength(2);
    expect(sources.filter((src) => src.loop)).toHaveLength(1);
    expect(sources.find((src) => src.loop)?.loopEnd).toBe(20);
    await engine.play('hover');
    await engine.play('hover');
    expect(requested().filter((url) => url.includes('hover'))).toHaveLength(1);
    expect(sources.filter((src) => !src.loop)).toHaveLength(3);
    expectStartedAndConnected(4);
    engine.dispose();
  });

  it('preserves mute, resumes the existing fading loop, and does not refetch cached ambience', async () => {
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    for (let i = 0; i < 30; i++) engine.setMuted(!engine.isMuted());
    await vi.advanceTimersByTimeAsync(450);
    const loops = () => sources.filter((src) => src.loop);
    expect(loops()).toHaveLength(1);
    expect(loops()[0].stop).not.toHaveBeenCalled();
    expectStartedAndConnected(2);
    engine.setMuted(true);
    await vi.advanceTimersByTimeAsync(450);
    expect(loops()[0].stop).toHaveBeenCalledTimes(1);
    await engine.play('tab');
    expect(requested()).not.toContain('/audio/tab.mp3');
    expectStartedAndConnected(2);
    engine.setMuted(false);
    await vi.advanceTimersByTimeAsync(150);
    expect(loops()).toHaveLength(2);
    expect(requested().filter((url) => url.includes('ambience'))).toHaveLength(1);
    expectStartedAndConnected(3);
    engine.setMuted(true);
    engine.dispose();
    const restored = createSound();
    expect(restored.isMuted()).toBe(true);
    gesture();
    await restored.play('paper');
    await vi.advanceTimersByTimeAsync(150);
    expect(requested()).toHaveLength(2);
    expectStartedAndConnected(3);
    restored.dispose();
  });

  it('backs off a failed decode and retries once after reconnect', async () => {
    const engine = createSound();
    fetchAudio.mockImplementationOnce(async () => { throw new Error('connection dropped'); });
    decode.mockRejectedValueOnce(new Error('corrupt audio'));
    gesture();
    await engine.play('paper');
    await settle();
    const attempts = requested().length;
    for (let i = 0; i < 50; i++) gesture();
    await Promise.all(Array.from({ length: 50 }, () => engine.play('paper')));
    await vi.advanceTimersByTimeAsync(200);
    expect(requested()).toHaveLength(attempts);
    events.dispatchEvent(new Event('online'));
    gesture();
    await engine.play('paper');
    await settle();
    expect(requested().filter((url) => url.includes('paper'))).toHaveLength(2);
    expect(requested().filter((url) => url.includes('ambience'))).toHaveLength(2);
    expect(sources.filter((src) => src.loop)).toHaveLength(1);
    expect(sources.filter((src) => !src.loop)).toHaveLength(1);
    expectStartedAndConnected(2);
    engine.dispose();
  });

  it('accepts the WebKit constructor and callback-only decoding', async () => {
    class LegacyAudioContext extends FakeAudioContext {
      constructor() {
        super();
        Object.assign(this, { decodeAudioData: (_data: ArrayBuffer, success: (value: { duration: number }) => void) => success({ duration: 20 }) });
      }
    }
    Object.assign(events, { AudioContext: undefined, webkitAudioContext: LegacyAudioContext });
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    expect(requested()).toEqual(['/audio/paper.mp3', '/audio/ambience.mp3']);
    expectStartedAndConnected(2);
    engine.dispose();
  });

  it('allows a later activation to resume and play audio when the first resume is pending', async () => {
    let resumedContext: FakeAudioContext | undefined;
    class SuspendedAudioContext extends FakeAudioContext {
      state = 'suspended';
      constructor() {
        super();
        resumedContext = this;
      }
    }
    resume.mockImplementationOnce(() => new Promise<void>(() => {}));
    resume.mockImplementationOnce(async () => { if (resumedContext) resumedContext.state = 'running'; });
    Object.assign(events, { AudioContext: SuspendedAudioContext });
    const engine = createSound();
    gesture();
    expect(resume).toHaveBeenCalledTimes(1);
    expect(resumedContext?.state).toBe('suspended');
    events.dispatchEvent(new Event('pointerup'));
    expect(resume).toHaveBeenCalledTimes(2);
    await settle();
    expect(resumedContext?.state).toBe('running');
    await engine.play('paper');
    await settle();
    expectStartedAndConnected(2);
    engine.dispose();
  });

  it('recovers an interrupted context after a later activation without refetching cached room or functional audio', async () => {
    let context!: FakeAudioContext;
    class InterruptibleAudioContext extends FakeAudioContext {
      constructor() {
        super();
        context = this;
      }
    }
    Object.assign(events, { AudioContext: InterruptibleAudioContext });
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    expectStartedAndConnected(2);

    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    context.state = 'interrupted';
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(150);
    expect(resume).not.toHaveBeenCalled();
    expect(sources).toHaveLength(2);

    resume.mockImplementationOnce(async () => { context.state = 'running'; });
    events.dispatchEvent(new Event('pointerup'));
    await settle();
    await engine.play('paper');
    await vi.advanceTimersByTimeAsync(150);
    expect(context.state).toBe('running');
    expect(resume).toHaveBeenCalledTimes(1);
    expect(sources.filter(src => src.loop)).toHaveLength(2);
    expect(sources.filter(src => !src.loop)).toHaveLength(2);
    expect(requested().filter(url => url.includes('/paper.'))).toHaveLength(1);
    expect(requested().filter(url => url.includes('/ambience.'))).toHaveLength(1);
    expectStartedAndConnected(4);
    engine.dispose();
  });

  it('backs off interrupted-context resume attempts and permits a later real activation if the first promise stalls', async () => {
    let context!: FakeAudioContext;
    class InterruptibleAudioContext extends FakeAudioContext {
      constructor() {
        super();
        context = this;
      }
    }
    Object.assign(events, { AudioContext: InterruptibleAudioContext });
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();

    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    context.state = 'interrupted';
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    resume.mockImplementationOnce(() => new Promise<void>(() => {}));
    events.dispatchEvent(new Event('pointerup'));
    expect(resume).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 100; i++) events.dispatchEvent(new Event('click'));
    await vi.advanceTimersByTimeAsync(999);
    events.dispatchEvent(new Event('pointerup'));
    expect(resume).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    resume.mockImplementationOnce(async () => { context.state = 'running'; });
    events.dispatchEvent(new Event('pointerup'));
    await settle();
    expect(resume).toHaveBeenCalledTimes(2);
    expect(context.state).toBe('running');
    for (let i = 0; i < 100; i++) events.dispatchEvent(new Event('click'));
    expect(resume).toHaveBeenCalledTimes(2);
    engine.dispose();
  });

  it('retries a failed ambience on a later gesture even without an online event', async () => {
    fetchAudio.mockImplementation(async (url) => {
      if (url.includes('ambience') && requested().filter((x) => x.includes('ambience')).length === 1) {
        throw new Error('temporary failure');
      }
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    });
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    expect(sources.filter((src) => src.loop)).toHaveLength(0);
    expectStartedAndConnected(1);
    for (let i = 0; i < 50; i++) gesture();
    await vi.advanceTimersByTimeAsync(200);
    expect(requested().filter((url) => url.includes('ambience'))).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1000);
    gesture();
    await vi.advanceTimersByTimeAsync(150);
    expect(requested().filter((url) => url.includes('ambience'))).toHaveLength(2);
    expect(sources.filter((src) => src.loop)).toHaveLength(1);
    expectStartedAndConnected(2);
    engine.dispose();
  });

  it('adjusts only the existing room loop for meaningful scene changes, without requests or new sources', async () => {
    const engine = createSound();
    engine.setScene('listening');
    expect(requested()).toEqual([]);
    gesture();
    await engine.play('paper');
    await settle();
    const loop = sources.find(src => src.loop)!;
    const room = loop.connect.mock.calls[0][0] as typeof gains[number];
    expect(room.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.16, 1.8);
    const previous = room.gain.linearRampToValueAtTime.mock.calls.length;
    engine.setScene('decision');
    expect(room.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0.135, 0.75);
    engine.setScene('room');
    expect(room.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0.22, 0.75);
    engine.setScene('room');
    expect(room.gain.linearRampToValueAtTime.mock.calls.length).toBe(previous + 2);
    expect(requested()).toEqual(['/audio/paper.mp3', '/audio/ambience.mp3']);
    expectStartedAndConnected(2);
    engine.dispose();
  });

  it('limits overlapping cues and lets a real filing cue supersede a lower-priority effect', async () => {
    const engine = createSound();
    gesture();
    await engine.play('hover');
    await engine.play('tab');
    await engine.play('paper');
    const effects = sources.filter(src => !src.loop);
    expect(effects).toHaveLength(3);
    await Promise.all(Array.from({ length: 100 }, () => engine.play('hover')));
    expect(sources.filter(src => !src.loop)).toHaveLength(3);
    await engine.play('stamp');
    const after = sources.filter(src => !src.loop);
    expect(after).toHaveLength(4);
    expect(effects[0].stop).toHaveBeenCalledWith(0.012);
    expect(after[3].start).toHaveBeenCalledWith(0.012);
    effects[0].onended?.();
    await engine.play('hover');
    expect(sources.filter(src => !src.loop)).toHaveLength(4);
    engine.setMuted(true);
    expect(after.slice(1).every(src => src.stop.mock.calls.length === 1)).toBe(true);
    engine.dispose();
  });

  it('does not play a stale loaded cue or restart muted and hidden sounds from an in-flight request', async () => {
    const engine = createSound();
    let finish!: (response: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    fetchAudio.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    gesture();
    const stale = engine.play('tab');
    await vi.advanceTimersByTimeAsync(601);
    finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await stale;
    expect(sources.filter(src => !src.loop)).toHaveLength(0);
    await engine.play('tab');
    expect(sources.filter(src => !src.loop)).toHaveLength(1);
    expect(requested().filter(url => url.includes('/tab.'))).toHaveLength(1);

    let late!: typeof finish;
    fetchAudio.mockImplementationOnce(() => new Promise(resolve => { late = resolve; }));
    const pending = engine.play('paper');
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    const count = sources.length;
    expect(sources.every(src => src.stop.mock.calls.length > 0)).toBe(true);
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    late({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await pending;
    expect(sources).toHaveLength(count);
    await vi.advanceTimersByTimeAsync(150);
    expect(sources.filter(src => src.loop)).toHaveLength(2);
    const requests = requested().length;
    engine.setMuted(true);
    await engine.play('token');
    expect(requested()).toHaveLength(requests);
    engine.dispose();
  });

  it('never fetches score on room entry or a quick interview, and a sustained pending interview plays one quiet loop', async () => {
    const engine = createSound();
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1500);
    expect(requested()).toEqual([]);
    gesture();
    await engine.play('paper');
    await vi.advanceTimersByTimeAsync(1199);
    expect(requested()).toEqual(['/audio/paper.mp3', '/audio/ambience.mp3']);
    engine.setScene('room');
    await vi.advanceTimersByTimeAsync(1500);
    expect(requested()).not.toContain('/audio/tension.mp3');

    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    const scores = () => sources.filter(src => src.loop && src.loopEnd === 12);
    expect(scores()).toHaveLength(1);
    const score = scores()[0];
    const scoreMix = score.connect.mock.calls[0][0] as typeof gains[number];
    expect(scoreMix.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.095, 1.4);
    expect(fetchAudio.mock.calls.find(([url]) => url.includes('tension'))?.[1]).toMatchObject({ priority: 'low' });
    for (let i = 0; i < 100; i++) {
      gesture();
      engine.setScene('listening');
    }
    await vi.advanceTimersByTimeAsync(6000);
    expect(requested().filter(url => url.includes('tension'))).toHaveLength(1);
    expect(scores()).toHaveLength(1);

    engine.setScene('room');
    expect(scoreMix.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0.0001, 0.8);
    await vi.advanceTimersByTimeAsync(850);
    expect(score.stop).toHaveBeenCalledTimes(1);
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    expect(scores()).toHaveLength(2);
    expect(requested().filter(url => url.includes('tension'))).toHaveLength(1);
    engine.dispose();
  });

  it('cancels a stale score request, ignores its late response and allows the next real operation to load once', async () => {
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    let finish!: (response: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    fetchAudio.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    const signal = fetchAudio.mock.calls.at(-1)?.[1]?.signal;
    expect(requested().at(-1)).toBe('/audio/tension.mp3');
    expect(signal?.aborted).toBe(false);
    engine.setScene('room');
    expect(signal?.aborted).toBe(true);
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    expect(requested().filter(url => url.includes('tension'))).toHaveLength(2);
    expect(sources.filter(src => src.loopEnd === 12)).toHaveLength(1);
    const decodeCount = decode.mock.calls.length;
    finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await settle();
    expect(decode.mock.calls).toHaveLength(decodeCount);
    expect(sources.filter(src => src.loopEnd === 12)).toHaveLength(1);
    engine.dispose();
  });

  it('checks current authoritative interview state at the timer and decode boundaries', async () => {
    let actualPending = true;
    const engine = createSound(() => actualPending);
    gesture();
    await engine.play('paper');
    await settle();
    engine.setScene('listening');
    actualPending = false;
    await vi.advanceTimersByTimeAsync(1300);
    expect(requested()).not.toContain('/audio/tension.mp3');
    engine.setScene('room');

    actualPending = true;
    let finish!: (response: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    fetchAudio.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    actualPending = false;
    finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await settle();
    expect(sources.filter(src => src.loopEnd === 12)).toHaveLength(0);
    engine.dispose();
  });

  it('keeps pending score silent on hidden/offline/mute/dispose, even when requests settle afterward', async () => {
    const engine = createSound();
    const scores = () => sources.filter(src => src.loopEnd === 12);
    const scoreRequests = () => requested().filter(url => url.includes('tension')).length;
    gesture();
    await engine.play('paper');
    await settle();
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(600);
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1300);
    expect(scoreRequests()).toBe(0);
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1200);
    expect(scores()).toHaveLength(1);
    Object.assign(navigator, { onLine: false });
    events.dispatchEvent(new Event('offline'));
    expect(scores()[0].stop).toHaveBeenCalledTimes(1);
    engine.setScene('room');
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1500);
    expect(scores()).toHaveLength(1);
    Object.assign(navigator, { onLine: true });
    events.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1200);
    expect(scores()).toHaveLength(2);
    expect(scoreRequests()).toBe(1);
    engine.setMuted(true);
    expect(scores()[1].stop).toHaveBeenCalledTimes(1);
    engine.setScene('room');
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1500);
    expect(scores()).toHaveLength(2);
    engine.setMuted(false);
    await vi.advanceTimersByTimeAsync(1200);
    expect(scores()).toHaveLength(3);
    engine.dispose();
    expect(scores()[2].stop).toHaveBeenCalledTimes(1);
  });

  it.each(['mute', 'hidden', 'offline', 'dispose'] as const)('aborts in-flight score immediately on %s without decoding or playing it', async (reason) => {
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    let finish!: (response: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    fetchAudio.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    const signal = fetchAudio.mock.calls.at(-1)?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    if (reason === 'mute') engine.setMuted(true);
    if (reason === 'hidden') {
      page.visibilityState = 'hidden';
      page.dispatchEvent(new Event('visibilitychange'));
    }
    if (reason === 'offline') {
      Object.assign(navigator, { onLine: false });
      events.dispatchEvent(new Event('offline'));
    }
    if (reason === 'dispose') engine.dispose();
    expect(signal?.aborted).toBe(true);
    const decodeCount = decode.mock.calls.length;
    finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await settle();
    expect(decode.mock.calls).toHaveLength(decodeCount);
    expect(sources.filter(src => src.loopEnd === 12)).toHaveLength(0);
    expect(requested().filter(url => url.includes('tension'))).toHaveLength(1);
    engine.dispose();
  });

  it('suppresses decorative hover and suspense in reduced-motion mode, but preserves functional cues and mute independence', async () => {
    const preference = Object.assign(new EventTarget(), { matches: true });
    Object.assign(events, { matchMedia: vi.fn(() => preference) });
    const engine = createSound();
    gesture();
    engine.setScene('listening');
    await engine.play('hover');
    await engine.play('paper');
    await vi.advanceTimersByTimeAsync(2500);
    expect(requested()).toEqual(['/audio/paper.mp3', '/audio/ambience.mp3']);
    expect(engine.isMuted()).toBe(false);
    expect(storage.has('empty-plinth-muted')).toBe(false);
    const before = sources.length;
    await engine.play('stamp');
    expect(sources).toHaveLength(before + 1);
    preference.matches = false;
    preference.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(1200);
    const score = sources.find(src => src.loopEnd === 12)!;
    expect(score).toBeDefined();
    await engine.play('hover');
    const hover = sources.filter(src => !src.loop).at(-1)!;
    expect(requested()).toContain('/audio/hover.mp3');
    preference.matches = true;
    preference.dispatchEvent(new Event('change'));
    expect(score.stop).toHaveBeenCalledTimes(1);
    expect(hover.stop).toHaveBeenCalledTimes(1);
    expect(engine.isMuted()).toBe(false);
    engine.dispose();
    const requests = requested().length;
    preference.matches = false;
    preference.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(requested()).toHaveLength(requests);
  });

  it('aborts a pending optional score and rejects a late decorative hover when reduced motion changes', async () => {
    const preference = Object.assign(new EventTarget(), { matches: false });
    Object.assign(events, { matchMedia: vi.fn(() => preference) });
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    let readyScore!: (response: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    let readyHover!: typeof readyScore;
    fetchAudio.mockImplementationOnce(() => new Promise(resolve => { readyScore = resolve; }));
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    const scoreSignal = fetchAudio.mock.calls.at(-1)?.[1]?.signal;
    fetchAudio.mockImplementationOnce(() => new Promise(resolve => { readyHover = resolve; }));
    const hover = engine.play('hover');
    preference.matches = true;
    preference.dispatchEvent(new Event('change'));
    expect(scoreSignal?.aborted).toBe(true);
    readyScore({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    readyHover({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await hover;
    await settle();
    expect(sources.filter(src => src.loopEnd === 12)).toHaveLength(0);
    expect(sources.filter(src => !src.loop)).toHaveLength(1);
    expect(engine.isMuted()).toBe(false);
    engine.dispose();
  });

  it('does not hammer a failed score while the same interview remains pending', async () => {
    const engine = createSound();
    gesture();
    await engine.play('paper');
    await settle();
    fetchAudio.mockImplementationOnce(async () => { throw new Error('network failure'); });
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    for (let i = 0; i < 100; i++) gesture();
    await vi.advanceTimersByTimeAsync(4000);
    expect(requested().filter(url => url.includes('tension'))).toHaveLength(1);
    expect(sources.filter(src => src.loopEnd === 12)).toHaveLength(0);
    engine.setScene('room');
    engine.setScene('listening');
    await vi.advanceTimersByTimeAsync(1200);
    expect(requested().filter(url => url.includes('tension'))).toHaveLength(2);
    expect(sources.filter(src => src.loopEnd === 12)).toHaveLength(1);
    engine.dispose();
  });

  it('does not reanimate audio after disposal while a request is in flight', async () => {
    let finish!: (res: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    fetchAudio.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const engine = createSound();
    gesture();
    const pending = engine.play('paper');
    engine.dispose();
    finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await pending;
    await settle();
    expect(sources).toHaveLength(0);
    expect(close).toHaveBeenCalledTimes(1);
    const attempts = requested().length;
    gesture();
    await engine.play('paper');
    expect(requested()).toHaveLength(attempts);
  });
});
