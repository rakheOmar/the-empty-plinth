import type { GameMachineState } from '@/state/game-machine';

type HealthSnapshot = Pick<GameMachineState, 'asyncStatus' | 'modelHealthRevision'>;
const STARTUP_RETRY_DELAYS = [1000, 2000, 4000, 4000, 4000] as const;

export function startModelHealthMonitor(
  read: () => HealthSnapshot,
  probe: (signal: AbortSignal) => Promise<boolean>,
  publish: (online: boolean) => void,
): () => void {
  let stopped = false;
  let timer: number | undefined;
  let startupTimer: number | undefined;
  let startupRetry = 0;
  let observedReady = false;
  let active: AbortController | null = null;
  let reconnect = navigator.onLine === false;
  const visible = () => document.visibilityState === 'visible';

  function cancelProbe() {
    const pending = active;
    active = null;
    pending?.abort();
  }

  function cancelStartupRetry() {
    if (startupTimer !== undefined) window.clearTimeout(startupTimer);
    startupTimer = undefined;
  }

  function scheduleStartupRetry() {
    if (observedReady || startupRetry >= STARTUP_RETRY_DELAYS.length || stopped || !visible()) return;
    cancelStartupRetry();
    startupTimer = window.setTimeout(() => {
      startupTimer = undefined;
      void poll();
    }, STARTUP_RETRY_DELAYS[startupRetry++]);
  }

  async function poll() {
    if (stopped || !visible() || active || read().asyncStatus === 'interviewing') return;
    cancelStartupRetry();
    const request = new AbortController();
    active = request;
    const revision = read().modelHealthRevision;
    let ok = false;
    try {
      ok = await probe(request.signal);
    } catch {}
    if (active !== request) return;
    active = null;
    if (stopped || !visible() || request.signal.aborted || read().modelHealthRevision !== revision || read().asyncStatus === 'interviewing') return;
    publish(ok);
    if (ok) {
      observedReady = true;
      cancelStartupRetry();
    } else scheduleStartupRetry();
  }

  function startForeground() {
    if (timer !== undefined) window.clearInterval(timer);
    timer = window.setInterval(() => void poll(), 25000);
    void poll();
  }

  function syncVisibility() {
    if (!visible()) {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
      cancelStartupRetry();
      cancelProbe();
    } else if (!stopped && timer === undefined) {
      startForeground();
    }
  }

  function noteOffline() {
    reconnect = true;
  }

  function noteOnline() {
    if (!reconnect) return;
    reconnect = false;
    if (stopped || !visible() || read().asyncStatus === 'interviewing') return;
    cancelProbe();
    startForeground();
  }

  document.addEventListener('visibilitychange', syncVisibility);
  window.addEventListener('offline', noteOffline);
  window.addEventListener('online', noteOnline);
  syncVisibility();
  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', syncVisibility);
    window.removeEventListener('offline', noteOffline);
    window.removeEventListener('online', noteOnline);
    if (timer !== undefined) window.clearInterval(timer);
    cancelStartupRetry();
    cancelProbe();
  };
}
