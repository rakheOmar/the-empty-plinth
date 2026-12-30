const STORAGE_KEY = 'empty-plinth-muted';
const RETRY_MS = 1000;
const AMBIENCE_DELAY_MS = 120;
const MAX_EFFECTS = 3;
const SCORE_DELAY_MS = 1200;
const SCORE_GAIN = 0.095;
const SCORE_FADE_SECONDS = 0.8;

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

export type SoundScene = 'room' | 'listening' | 'decision';

const SCENE_GAIN: Record<SoundScene, number> = {
  room: 0.22,
  listening: 0.16,
  decision: 0.135,
};

type Cue = { gain: number; priority: number; cooldown: number; maxDelay: number };
const SOUNDS: Record<SoundName, Cue> = {
  tab:      { gain: 0.22, priority: 1, cooldown: 80,  maxDelay: 500 },
  hover:    { gain: 0.06, priority: 0, cooldown: 90,  maxDelay: 300 },
  paper:    { gain: 0.26, priority: 2, cooldown: 110, maxDelay: 1800 },
  discover: { gain: 0.24, priority: 4, cooldown: 150, maxDelay: 1800 },
  token:    { gain: 0.28, priority: 3, cooldown: 90,  maxDelay: 1500 },
  send:     { gain: 0.26, priority: 3, cooldown: 90,  maxDelay: 1100 },
  reply:    { gain: 0.24, priority: 4, cooldown: 90,  maxDelay: 1500 },
  error:    { gain: 0.22, priority: 5, cooldown: 110, maxDelay: 1500 },
  stamp:    { gain: 0.34, priority: 5, cooldown: 150, maxDelay: 1800 },
};

type AssetName = SoundName | 'ambience' | 'tension';
type Effect = { source: AudioBufferSourceNode; gain: GainNode };
type ScoreLoad = { controller: AbortController | null };

export interface SoundEngine {
  play(name: SoundName): Promise<void>;
  setScene(scene: SoundScene): void;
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

export function createSound(stillListening: () => boolean = () => true): SoundEngine {
  let ctx: AudioContext | null = null;
  let unlocked = false;
  let disposed = false;
  let muted = getStoredMute();
  let resuming = false;
  let lastInterruptedResumeAt = -Infinity;
  let scene: SoundScene = 'room';
  let foreground = typeof document === 'undefined' || document.visibilityState !== 'hidden';
  let motionPreference: MediaQueryList | null = null;
  try { motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null; } catch {}
  let reducedStimulus = motionPreference?.matches ?? false;
  let effectsEpoch = 0;
  let ambientNode: AudioBufferSourceNode | null = null;
  let ambientGain: GainNode | null = null;
  let ambientLoading = false;
  let retryAmbienceOnSettle = false;
  let ambientTimer: number | null = null;
  let fadeTimer: number | null = null;
  let scoreNode: AudioBufferSourceNode | null = null;
  let scoreGain: GainNode | null = null;
  let scoreLoad: ScoreLoad | null = null;
  let scoreAttempted = false;
  let scoreTimer: number | null = null;
  let scoreFadeTimer: number | null = null;
  const buffers = new Map<AssetName, AudioBuffer>();
  const loading = new Map<AssetName, Promise<AudioBuffer | null>>();
  const retryAfter = new Map<AssetName, number>();
  const activeEffects = new Map<SoundName, Effect>();
  const retiringEffects = new Set<Effect>();
  const lastCueAt = new Map<SoundName, number>();
  const abort = typeof AbortController === 'undefined' ? null : new AbortController();

  const enabled = (): boolean => !disposed && unlocked && !muted && foreground;

  const ensureCtx = (activation = false): AudioContext | null => {
    if (!enabled()) return null;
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
    const interrupted = ctx.state === 'interrupted';
    const retryInterrupted = interrupted && activation && performance.now() - lastInterruptedResumeAt >= RETRY_MS;
    if ((ctx.state === 'suspended' && (!resuming || activation)) || retryInterrupted) {
      if (retryInterrupted) lastInterruptedResumeAt = performance.now();
      resuming = true;
      try {
        void Promise.resolve(ctx.resume()).then(() => {
          resuming = false;
          if (ctx?.state === 'running') {
            scheduleAmbience();
            scheduleScore();
          }
        }, () => { resuming = false; });
      } catch {
        resuming = false;
      }
    }
    return ctx;
  };

  const loadBuffer = (name: AssetName, signal = abort?.signal): Promise<AudioBuffer | null> => {
    const existing = buffers.get(name);
    if (existing) return Promise.resolve(existing);
    const pending = loading.get(name);
    if (pending) return pending;
    const ac = ensureCtx();
    if (!ac || signal?.aborted || navigator.onLine === false || (retryAfter.get(name) ?? 0) > performance.now()) {
      return Promise.resolve(null);
    }

    let request: Promise<Response>;
    try {
      request = fetch(`/audio/${name}.mp3`, {
        signal,
        priority: name === 'ambience' || name === 'hover' || name === 'tension' ? 'low' : 'high',
      });
    } catch {
      if (!disposed && !signal?.aborted) retryAfter.set(name, performance.now() + RETRY_MS);
      return Promise.resolve(null);
    }
    const promise = request
      .then((res) => {
        if (!res.ok) throw new Error(`Audio request failed: ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => disposed || signal?.aborted ? null : new Promise<AudioBuffer>((resolve, reject) => {
        const decoded = ac.decodeAudioData(ab, resolve, reject);
        if (decoded) void decoded.then(resolve, reject);
      }))
      .then((buf) => {
        if (buf && !disposed && !signal?.aborted) {
          buffers.set(name, buf);
          retryAfter.delete(name);
          return buf;
        }
        return null;
      })
      .catch(() => {
        if (!disposed && !signal?.aborted) retryAfter.set(name, performance.now() + RETRY_MS);
        return null;
      })
      .finally(() => { if (loading.get(name) === promise) loading.delete(name); });

    loading.set(name, promise);
    return promise;
  };

  const rampGain = (gain: AudioParam, target: number, seconds: number): void => {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (typeof gain.cancelAndHoldAtTime === 'function') {
      gain.cancelAndHoldAtTime(now);
    } else {
      const from = Math.max(0, gain.value);
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(from, now);
    }
    gain.linearRampToValueAtTime(target, now + seconds);
  };

  const rampAmbience = (seconds = 0.75): void => {
    if (!ambientGain || !ctx) return;
    rampGain(ambientGain.gain, SCENE_GAIN[scene], seconds);
  };

  const clearAmbientNodes = (): void => {
    try { ambientNode?.disconnect(); } catch {}
    try { ambientGain?.disconnect(); } catch {}
    ambientNode = null;
    ambientGain = null;
  };

  const startAmbience = async (): Promise<void> => {
    if (!enabled() || ambientLoading) return;
    if (ambientNode) {
      if (fadeTimer !== null) {
        window.clearTimeout(fadeTimer);
        fadeTimer = null;
        try { rampAmbience(0.5); } catch {}
      }
      return;
    }
    ambientLoading = true;
    try {
      const buf = await loadBuffer('ambience');
      if (!buf || !enabled() || ambientNode) return;
      const ac = ensureCtx();
      if (!ac || ac.state !== 'running') return;
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopEnd = Math.min(buf.duration, 20);
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.0001, ac.currentTime);
      gain.gain.linearRampToValueAtTime(SCENE_GAIN[scene], ac.currentTime + 1.8);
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
    if (!enabled() || ambientLoading || ambientTimer !== null) return;
    if (ambientNode) {
      if (fadeTimer !== null) void startAmbience();
      return;
    }
    ambientTimer = window.setTimeout(() => {
      ambientTimer = null;
      void startAmbience();
    }, AMBIENCE_DELAY_MS);
  };

  const stopAmbience = (immediate = false): void => {
    if (ambientTimer !== null) {
      window.clearTimeout(ambientTimer);
      ambientTimer = null;
    }
    if (immediate) {
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      fadeTimer = null;
      try { ambientNode?.stop(); } catch {}
      clearAmbientNodes();
      return;
    }
    if (!ambientNode || !ctx || !ambientGain || fadeTimer !== null) return;
    const old = ambientNode;
    try {
      rampGain(ambientGain.gain, 0.0001, 0.35);
      fadeTimer = window.setTimeout(() => {
        try { old.stop(); } catch {}
        clearAmbientNodes();
        fadeTimer = null;
      }, 400);
    } catch {
      try { old.stop(); } catch {}
      clearAmbientNodes();
    }
  };

  const scoreAllowed = (): boolean => enabled() && !reducedStimulus && scene === 'listening' && navigator.onLine !== false && stillListening();

  const clearScoreNodes = (): void => {
    try { scoreNode?.disconnect(); } catch {}
    try { scoreGain?.disconnect(); } catch {}
    scoreNode = null;
    scoreGain = null;
  };

  const startScore = async (): Promise<void> => {
    if (!scoreAllowed() || scoreAttempted || scoreLoad || scoreNode) return;
    scoreAttempted = true;
    const run: ScoreLoad = { controller: typeof AbortController === 'undefined' ? null : new AbortController() };
    scoreLoad = run;
    try {
      const buf = await loadBuffer('tension', run.controller?.signal);
      if (!buf || scoreLoad !== run || !scoreAllowed() || scoreNode) return;
      const ac = ensureCtx();
      if (!ac || ac.state !== 'running') return;
      const source = ac.createBufferSource();
      const gain = ac.createGain();
      source.buffer = buf;
      source.loop = true;
      source.loopEnd = Math.min(buf.duration, 12);
      gain.gain.setValueAtTime(0.0001, ac.currentTime);
      gain.gain.linearRampToValueAtTime(SCORE_GAIN, ac.currentTime + 1.4);
      source.connect(gain);
      gain.connect(ac.destination);
      source.start();
      scoreNode = source;
      scoreGain = gain;
    } catch {
    } finally {
      if (scoreLoad === run) scoreLoad = null;
    }
  };

  const scheduleScore = (): void => {
    if (!scoreAllowed() || scoreAttempted || scoreLoad || scoreNode || scoreTimer !== null) return;
    scoreTimer = window.setTimeout(() => {
      scoreTimer = null;
      void startScore();
    }, SCORE_DELAY_MS);
  };

  const stopScore = (immediate = false): void => {
    if (scoreTimer !== null) {
      window.clearTimeout(scoreTimer);
      scoreTimer = null;
    }
    if (scoreLoad) {
      scoreLoad.controller?.abort();
      scoreLoad = null;
      loading.delete('tension');
    }
    if (immediate) {
      if (scoreFadeTimer !== null) window.clearTimeout(scoreFadeTimer);
      scoreFadeTimer = null;
      try { scoreNode?.stop(); } catch {}
      clearScoreNodes();
      return;
    }
    if (!scoreNode || !scoreGain || !ctx || scoreFadeTimer !== null) return;
    const old = scoreNode;
    try {
      rampGain(scoreGain.gain, 0.0001, SCORE_FADE_SECONDS);
      scoreFadeTimer = window.setTimeout(() => {
        try { old.stop(); } catch {}
        clearScoreNodes();
        scoreFadeTimer = null;
        scheduleScore();
      }, Math.ceil(SCORE_FADE_SECONDS * 1000) + 40);
    } catch {
      try { old.stop(); } catch {}
      clearScoreNodes();
      scheduleScore();
    }
  };

  const finishEffect = (name: SoundName, effect: Effect): void => {
    if (activeEffects.get(name) === effect) activeEffects.delete(name);
    retiringEffects.delete(effect);
    try { effect.source.disconnect(); } catch {}
    try { effect.gain.disconnect(); } catch {}
  };

  const stopEffects = (): void => {
    effectsEpoch++;
    for (const [name, effect] of activeEffects) {
      try { effect.source.stop(); } catch {}
      finishEffect(name, effect);
    }
    for (const effect of retiringEffects) {
      try { effect.source.stop(); } catch {}
      try { effect.source.disconnect(); } catch {}
      try { effect.gain.disconnect(); } catch {}
    }
    retiringEffects.clear();
    lastCueAt.clear();
  };

  const lowestPriority = (): [SoundName, Effect] | undefined => {
    let lowest: [SoundName, Effect] | undefined;
    for (const entry of activeEffects) {
      if (!lowest || SOUNDS[entry[0]].priority < SOUNDS[lowest[0]].priority) lowest = entry;
    }
    return lowest;
  };

  const unlock = (event: Event): void => {
    if (disposed) return;
    unlocked = true;
    if (!enabled()) return;
    ensureCtx(event.type !== 'pointerdown' || navigator.userActivation?.isActive === true);
    scheduleAmbience();
    scheduleScore();
  };

  const reconnect = (): void => {
    retryAfter.clear();
    if (ambientLoading) retryAmbienceOnSettle = true;
    else scheduleAmbience();
    scheduleScore();
  };

  const onOffline = (): void => { stopScore(true); };

  const onVisibility = (): void => {
    foreground = document.visibilityState !== 'hidden';
    if (!foreground) {
      stopEffects();
      stopAmbience(true);
      stopScore(true);
    } else if (enabled()) {
      ensureCtx();
      scheduleAmbience();
      scheduleScore();
    }
  };

  const onMotionPreference = (): void => {
    reducedStimulus = motionPreference?.matches ?? false;
    if (reducedStimulus) {
      stopScore(true);
      const hover = activeEffects.get('hover');
      if (hover) {
        try { hover.source.stop(); } catch {}
        finishEffect('hover', hover);
      }
    } else {
      scheduleScore();
    }
  };

  const play = async (name: SoundName): Promise<void> => {
    if (!enabled() || (name === 'hover' && reducedStimulus) || !Object.prototype.hasOwnProperty.call(SOUNDS, name)) return;
    const cue = SOUNDS[name];
    if (activeEffects.has(name) || (!buffers.has(name) && loading.has(name))) return;
    const inputAt = performance.now();
    if (inputAt - (lastCueAt.get(name) ?? -Infinity) < cue.cooldown) return;
    const lowest = activeEffects.size >= MAX_EFFECTS ? lowestPriority() : undefined;
    if (lowest && SOUNDS[lowest[0]].priority >= cue.priority) return;

    const ac = ensureCtx();
    if (!ac) return;
    lastCueAt.set(name, inputAt);
    const epoch = effectsEpoch;
    const pending = loadBuffer(name);
    if (ambientTimer !== null) {
      window.clearTimeout(ambientTimer);
      ambientTimer = null;
      void startAmbience();
    }
    const buf = await pending;
    if (!buf || !enabled() || (name === 'hover' && reducedStimulus) || epoch !== effectsEpoch || ac.state !== 'running' ||
      performance.now() - inputAt > cue.maxDelay || activeEffects.has(name)) return;

    let startsAt = ac.currentTime;
    const candidate = activeEffects.size >= MAX_EFFECTS ? lowestPriority() : undefined;
    if (candidate) {
      const [oldName, effect] = candidate;
      if (SOUNDS[oldName].priority >= cue.priority) return;
      activeEffects.delete(oldName);
      retiringEffects.add(effect);
      try {
        rampGain(effect.gain.gain, 0, 0.012);
        startsAt += 0.012;
        effect.source.stop(startsAt);
      } catch {
        try { effect.source.stop(); } catch {}
        finishEffect(oldName, effect);
      }
    }
    try {
      const source = ac.createBufferSource();
      const gain = ac.createGain();
      const effect = { source, gain };
      source.buffer = buf;
      gain.gain.value = cue.gain;
      source.connect(gain);
      gain.connect(ac.destination);
      source.onended = () => finishEffect(name, effect);
      activeEffects.set(name, effect);
      try {
        source.start(startsAt);
      } catch {
        finishEffect(name, effect);
      }
    } catch {}
  };

  const setScene = (next: SoundScene): void => {
    if (disposed || next === scene || !Object.prototype.hasOwnProperty.call(SCENE_GAIN, next)) return;
    scene = next;
    if (scene === 'listening') {
      scoreAttempted = false;
      scheduleScore();
    } else {
      stopScore();
    }
    if (enabled() && fadeTimer === null) {
      try { rampAmbience(); } catch {}
    }
  };

  const setMuted = (next: boolean): void => {
    if (disposed || muted === Boolean(next)) return;
    muted = Boolean(next);
    try {
      localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    } catch {}
    if (muted) {
      stopEffects();
      stopAmbience();
      stopScore(true);
    } else if (enabled()) {
      ensureCtx();
      scheduleAmbience();
      scheduleScore();
    }
  };

  const gestureEvents = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
  for (const event of gestureEvents) window.addEventListener(event, unlock, { passive: true, capture: true });
  window.addEventListener('online', reconnect);
  window.addEventListener('offline', onOffline);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  if (motionPreference?.addEventListener) motionPreference.addEventListener('change', onMotionPreference);
  else motionPreference?.addListener?.(onMotionPreference);

  return {
    play,
    setScene,
    setMuted,
    isMuted: () => muted,
    dispose() {
      if (disposed) return;
      disposed = true;
      abort?.abort();
      for (const event of gestureEvents) window.removeEventListener(event, unlock, { capture: true });
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', onOffline);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      if (motionPreference?.removeEventListener) motionPreference.removeEventListener('change', onMotionPreference);
      else motionPreference?.removeListener?.(onMotionPreference);
      stopEffects();
      stopAmbience(true);
      stopScore(true);
      buffers.clear();
      loading.clear();
      if (ctx) {
        try { void Promise.resolve(ctx.close()).catch(() => {}); } catch {}
        ctx = null;
      }
    },
  };
}
