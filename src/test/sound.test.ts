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
  startedWith: Array<{ duration: number | undefined; connected: boolean }>;
};

const sources: FakeSource[] = [];
const destinations = new Set<object>();
const decode = vi.fn(async () => ({ duration: 20 }));
const close = vi.fn(async () => {});
const resume = vi.fn(async () => {});
const fetchAudio = vi.fn(async (_url: string) => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
const storage = new Map<string, string>();
let events: EventTarget;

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
      startedWith: [],
    };
    sources.push(src);
    return src;
  }
  createGain() {
    return {
      gain: { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() },
      connect: vi.fn((target: object) => target),
    };
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  sources.length = 0;
  destinations.clear();
  storage.clear();
  resume.mockReset().mockResolvedValue(undefined);
  close.mockReset().mockResolvedValue(undefined);
  fetchAudio.mockReset().mockImplementation(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
  decode.mockReset().mockImplementation(async () => ({ duration: 20 }));
  events = Object.assign(new EventTarget(), { AudioContext: FakeAudioContext, setTimeout, clearTimeout });
  vi.stubGlobal('window', events);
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
    expect(sources.filter((src) => !src.loop)).toHaveLength(101);
    expect(sources.filter((src) => src.loop)).toHaveLength(1);
    expect(sources.find((src) => src.loop)?.loopEnd).toBe(20);
    await engine.play('hover');
    await engine.play('hover');
    expect(requested().filter((url) => url.includes('hover'))).toHaveLength(1);
    expect(sources.filter((src) => !src.loop)).toHaveLength(102);
    expectStartedAndConnected(103);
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
