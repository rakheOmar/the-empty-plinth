const STORAGE_KEY = 'empty-plinth-muted';
const RETRY_MS = 1000;
const AMBIENCE_DELAY_MS = 120;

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

const SOUNDS: Record<SoundName, number> = {
  tab: 0.22,
  hover: 0.06,
  paper: 0.26,
  discover: 0.24,
  token: 0.28,
  send: 0.26,
  reply: 0.24,
  error: 0.22,
  stamp: 0.34,
};

type AssetName = SoundName | 'ambience';

export interface SoundEngine {
  play(name: SoundName): Promise<void>;
  setMuted(next: boolean): void;
  isMuted(): boolean;
  dispose(): void;
}

export function getStoredMute(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function createSound(): SoundEngine {
  let ctx: AudioContext | null = null;
  let unlocked = false;
  let disposed = false;
  let muted = getStoredMute();
  let resuming = false;
  let ambientNode: AudioBufferSourceNode | null = null;
  let ambientGain: GainNode | null = null;
  let ambientLoading = false;
  let retryAmbienceOnSettle = false;
  let ambientTimer: number | null = null;
  let fadeTimer: number | null = null;
  let lastHoverAt = -Infinity;
  const buffers = new Map<AssetName, AudioBuffer>();
  const loading = new Map<AssetName, Promise<AudioBuffer | null>>();
  const retryAfter = new Map<AssetName, number>();
  const abort = typeof AbortController === 'undefined' ? null : new AbortController();


  const ensureCtx = (activation = false): AudioContext | null => {
    if (disposed || !unlocked || muted) return null;
    if (!ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended' && (!resuming || activation)) {
      resuming = true;
      try {
        void Promise.resolve(ctx.resume()).then(() => { resuming = false; }, () => { resuming = false; });
      } catch {
        resuming = false;
      }
    }
    return ctx;
  };

  const loadBuffer = (name: AssetName): Promise<AudioBuffer | null> => {
    const existing = buffers.get(name);
    if (existing) return Promise.resolve(existing);
    const pending = loading.get(name);
    if (pending) return pending;
    const ac = ensureCtx();
    if (!ac || navigator.onLine === false || (retryAfter.get(name) ?? 0) > performance.now()) {
      return Promise.resolve(null);
    }

    const promise = fetch(`/audio/${name}.mp3`, {
      signal: abort?.signal,
      priority: name === 'ambience' ? 'low' : 'high',
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Audio request failed: ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => disposed ? null : new Promise<AudioBuffer>((resolve, reject) => {
        const decoded = ac.decodeAudioData(ab, resolve, reject);
        if (decoded) void decoded.then(resolve, reject);
      }))
      .then((buf) => {
        if (buf && !disposed) {
          buffers.set(name, buf);
          retryAfter.delete(name);
          return buf;
        }
        return null;
      })
      .catch(() => {
        if (!disposed) retryAfter.set(name, performance.now() + RETRY_MS);
        return null;
      })
      .finally(() => { loading.delete(name); });

    loading.set(name, promise);
    return promise;
  };

  const rampAmbience = (): void => {
    if (!ambientGain || !ctx) return;
    ambientGain.gain.cancelScheduledValues(ctx.currentTime);
    ambientGain.gain.setValueAtTime(Math.max(0.0001, ambientGain.gain.value), ctx.currentTime);
    ambientGain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + 1.8);
  };

  const startAmbience = async (): Promise<void> => {
    if (disposed || muted || !unlocked || ambientLoading) return;
    if (ambientNode) {
      if (fadeTimer !== null) {
        window.clearTimeout(fadeTimer);
        fadeTimer = null;
        try { rampAmbience(); } catch {}
      }
      return;
    }
    ambientLoading = true;
    try {
      const buf = await loadBuffer('ambience');
      if (!buf || muted || ambientNode || disposed) return;
      const ac = ensureCtx();
      if (!ac) return;
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopEnd = Math.min(buf.duration, 20);
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.0001, ac.currentTime);
      gain.gain.linearRampToValueAtTime(0.075, ac.currentTime + 1.8);
      src.connect(gain);
      gain.connect(ac.destination);
      src.start();
      ambientNode = src;
      ambientGain = gain;
    } catch {
    } finally {
      ambientLoading = false;
      if (retryAmbienceOnSettle) {
        retryAmbienceOnSettle = false;
        if (!ambientNode) {
          retryAfter.delete('ambience');
          scheduleAmbience();
        }
      }
    }
  };

  const scheduleAmbience = (): void => {
    if (disposed || muted || !unlocked || ambientLoading || ambientTimer !== null) return;
    if (ambientNode) {
      if (fadeTimer !== null) void startAmbience();
      return;
    }
    ambientTimer = window.setTimeout(() => {
      ambientTimer = null;
      void startAmbience();
    }, AMBIENCE_DELAY_MS);
  };

  const stopAmbience = (): void => {
    if (ambientTimer !== null) {
      window.clearTimeout(ambientTimer);
      ambientTimer = null;
    }
    if (!ambientNode || !ctx || !ambientGain || fadeTimer !== null) return;
    const old = ambientNode;
    try {
      ambientGain.gain.cancelScheduledValues(ctx.currentTime);
      ambientGain.gain.setValueAtTime(Math.max(0.0001, ambientGain.gain.value), ctx.currentTime);
      ambientGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      fadeTimer = window.setTimeout(() => {
        try { old.stop(); } catch {}
        ambientNode = null;
        ambientGain = null;
        fadeTimer = null;
      }, 400);
    } catch {
      try { old.stop(); } catch {}
      ambientNode = null;
      ambientGain = null;
    }
  };

  const unlock = (event: Event): void => {
    if (disposed) return;
    unlocked = true;
    if (muted) return;
    ensureCtx(event.type !== 'pointerdown' || navigator.userActivation?.isActive === true);
    scheduleAmbience();
  };

  const reconnect = (): void => {
    retryAfter.clear();
    if (ambientLoading) retryAmbienceOnSettle = true;
    else scheduleAmbience();
  };

  const play = async (name: SoundName): Promise<void> => {
    if (muted || !unlocked || disposed || !Object.prototype.hasOwnProperty.call(SOUNDS, name)) return;
    if (!buffers.has(name) && loading.has(name)) return;
    if (name === 'hover') {
      const now = performance.now();
      if (now - lastHoverAt < 90) return;
      lastHoverAt = now;
    }
    const ac = ensureCtx();
    if (!ac) return;
    const pending = loadBuffer(name);
    if (ambientTimer !== null) {
      window.clearTimeout(ambientTimer);
      ambientTimer = null;
      void startAmbience();
    }
    const buf = await pending;
    if (!buf || muted || disposed) return;
    try {
      const src = ac.createBufferSource();
      const gain = ac.createGain();
      src.buffer = buf;
      gain.gain.value = SOUNDS[name];
      src.connect(gain);
      gain.connect(ac.destination);
      src.start();
    } catch {}
  };

  const setMuted = (next: boolean): void => {
    if (disposed) return;
    muted = Boolean(next);
    try {
      localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    } catch {}
    if (muted) stopAmbience();
    else if (unlocked) {
      ensureCtx();
      scheduleAmbience();
    }
  };

  const gestureEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
  for (const event of gestureEvents) window.addEventListener(event, unlock, { passive: true, capture: true });
  window.addEventListener('online', reconnect);

  return {
    play,
    setMuted,
    isMuted: () => muted,
    dispose() {
      if (disposed) return;
      disposed = true;
      abort?.abort();
      for (const event of gestureEvents) window.removeEventListener(event, unlock, { capture: true });
      window.removeEventListener('online', reconnect);
      if (ambientTimer !== null) window.clearTimeout(ambientTimer);
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      try { ambientNode?.stop(); } catch {}
      ambientNode = null;
      ambientGain = null;
      buffers.clear();
      loading.clear();
      if (ctx) {
        try { void Promise.resolve(ctx.close()).catch(() => {}); } catch {}
        ctx = null;
      }
    },
  };
}
