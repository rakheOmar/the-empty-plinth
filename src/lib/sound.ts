// Lightweight Web Audio SFX + seamless looping ambience (earshot WAV assets).
const STORAGE_KEY = 'empty-plinth-muted';

export type SoundName =
  | 'tab'
  | 'hover'
  | 'paper'
  | 'discover'
  | 'token'
  | 'send'
  | 'reply'
  | 'error'
  | 'stamp';

const SOUNDS: Record<SoundName, { url: string; gain: number }> = {
  tab: { url: '/audio/tab.wav', gain: 0.22 },
  hover: { url: '/audio/hover.wav', gain: 0.06 },
  paper: { url: '/audio/paper.wav', gain: 0.26 },
  discover: { url: '/audio/discover.wav', gain: 0.24 },
  token: { url: '/audio/token.wav', gain: 0.28 },
  send: { url: '/audio/send.wav', gain: 0.26 },
  reply: { url: '/audio/reply.wav', gain: 0.24 },
  error: { url: '/audio/error.wav', gain: 0.22 },
  stamp: { url: '/audio/stamp.wav', gain: 0.34 },
};

export interface SoundEngine {
  play(name: SoundName): Promise<void>;
  setMuted(next: boolean): void;
  isMuted(): boolean;
  dispose(): void;
}

export function createSound(): SoundEngine {
  let ctx: AudioContext | null = null;
  let muted = false;
  let ambientNode: AudioBufferSourceNode | null = null;
  let ambientGain: GainNode | null = null;
  let ambientLoading = false;
  let lastHoverAt = 0;
  const buffers = new Map<string, AudioBuffer>();
  const loading = new Map<string, Promise<AudioBuffer | null>>();

  try {
    muted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    muted = false;
  }

  const ensureCtx = (): AudioContext | null => {
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const loadBuffer = (name: string, urlOverride?: string): Promise<AudioBuffer | null> => {
    const existing = buffers.get(name);
    if (existing) return Promise.resolve(existing);
    const pending = loading.get(name);
    if (pending) return pending;

    const url = urlOverride ?? SOUNDS[name as SoundName]?.url;
    if (!url) return Promise.resolve(null);

    const promise = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => {
        if (!ab) return null;
        const ac = ensureCtx();
        if (!ac) return null;
        return ac.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        if (buf) buffers.set(name, buf);
        loading.delete(name);
        return buf;
      })
      .catch(() => {
        loading.delete(name);
        return null;
      });

    loading.set(name, promise);
    return promise;
  };

  const startAmbience = async (): Promise<void> => {
    if (muted || ambientNode || ambientLoading) return;
    ambientLoading = true;
    try {
      const buf = await loadBuffer('ambience', '/audio/ambience.wav');
      if (!buf || muted || ambientNode) return;
      const ac = ensureCtx();
      if (!ac) return;
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.0001, ac.currentTime);
      gain.gain.linearRampToValueAtTime(0.075, ac.currentTime + 1.8);
      src.connect(gain);
      gain.connect(ac.destination);
      src.start();
      ambientNode = src;
      ambientGain = gain;
    } finally {
      ambientLoading = false;
    }
  };

  const stopAmbience = (): void => {
    if (!ambientNode || !ctx || !ambientGain) return;
    try {
      ambientGain.gain.cancelScheduledValues(ctx.currentTime);
      ambientGain.gain.setValueAtTime(Math.max(0.0001, ambientGain.gain.value), ctx.currentTime);
      ambientGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      const old = ambientNode;
      ambientNode = null;
      ambientGain = null;
      window.setTimeout(() => {
        try {
          old.stop();
        } catch {
          // already stopped
        }
      }, 400);
    } catch {
      ambientNode = null;
      ambientGain = null;
    }
  };

  const preload = (): void => {
    if (muted) return;
    ensureCtx();
    for (const name of Object.keys(SOUNDS)) void loadBuffer(name);
    void startAmbience();
  };

  const play = async (name: SoundName): Promise<void> => {
    if (muted || !SOUNDS[name]) return;
    if (name === 'hover') {
      const now = performance.now();
      if (now - lastHoverAt < 90) return;
      lastHoverAt = now;
    }
    const ac = ensureCtx();
    if (!ac) return;
    const buf = buffers.get(name) ?? (await loadBuffer(name));
    if (!buf || muted) return;
    try {
      const src = ac.createBufferSource();
      const gain = ac.createGain();
      src.buffer = buf;
      gain.gain.value = SOUNDS[name].gain;
      src.connect(gain);
      gain.connect(ac.destination);
      src.start();
    } catch {
      // ignore playback race
    }
  };

  const setMuted = (next: boolean): void => {
    muted = Boolean(next);
    try {
      localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // ignore storage failure
    }
    if (muted) stopAmbience();
    else preload();
  };

  window.addEventListener('pointerdown', preload, { once: true, passive: true });
  window.addEventListener('keydown', preload, { once: true, passive: true });

  return {
    play,
    setMuted,
    isMuted: () => muted,
    dispose() {
      stopAmbience();
      window.removeEventListener('pointerdown', preload);
      window.removeEventListener('keydown', preload);
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
