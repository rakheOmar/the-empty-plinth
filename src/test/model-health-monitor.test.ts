import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startModelHealthMonitor } from '@/lib/model-health-monitor';
import type { GameMachineState } from '@/state/game-machine';

function deferredProbe() {
  const pending: Array<{ signal: AbortSignal; resolve: (ok: boolean) => void }> = [];
  const probe = vi.fn((signal: AbortSignal) => new Promise<boolean>(resolve => pending.push({ signal, resolve })));
  return { probe, pending };
}

let page: EventTarget & { visibilityState: 'visible' | 'hidden' };
let network: EventTarget;
let navigatorState: { onLine: boolean };
let state: Pick<GameMachineState, 'modelHealthRevision' | 'asyncStatus'>;
let stop: (() => void) | undefined;
const flush = () => Promise.resolve();

function visibility(next: 'visible' | 'hidden') {
  page.visibilityState = next;
  page.dispatchEvent(new Event('visibilitychange'));
}

function connectivity(next: boolean) {
  navigatorState.onLine = next;
  network.dispatchEvent(new Event(next ? 'online' : 'offline'));
}

beforeEach(() => {
  vi.useFakeTimers();
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' as const });
  network = new EventTarget();
  navigatorState = { onLine: true };
  state = { asyncStatus: 'idle', modelHealthRevision: 0 };
  vi.stubGlobal('document', page);
  vi.stubGlobal('navigator', navigatorState);
  vi.stubGlobal('window', Object.assign(network, { setInterval, clearInterval, setTimeout, clearTimeout }));
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('advisory model health lifecycle', () => {
  it('tries a bounded startup burst only until ready, then retains the steady interval', async () => {
    const {probe,pending}=deferredProbe();
    const publish=vi.fn();
    stop=startModelHealthMonitor(()=>state,probe,publish);
    pending[0].resolve(false);await flush();
    await vi.advanceTimersByTimeAsync(999);expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);expect(probe).toHaveBeenCalledTimes(2);
    pending[1].resolve(false);await flush();
    await vi.advanceTimersByTimeAsync(2000);expect(probe).toHaveBeenCalledTimes(3);
    pending[2].resolve(true);await flush();
    await vi.advanceTimersByTimeAsync(21999);expect(probe).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);expect(probe).toHaveBeenCalledTimes(4);
    pending[3].resolve(false);await flush();
    await vi.advanceTimersByTimeAsync(24999);expect(probe).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1);expect(probe).toHaveBeenCalledTimes(5);
  });

  it('exhausts at most five extra startup retries while the model stays unavailable', async () => {
    const {probe,pending}=deferredProbe();
    stop=startModelHealthMonitor(()=>state,probe,vi.fn());
    for(const [i,delay] of [1000,2000,4000,4000,4000].entries()) {
      pending[i].resolve(false);await flush();
      await vi.advanceTimersByTimeAsync(delay);expect(probe).toHaveBeenCalledTimes(i+2);
    }
    pending[5].resolve(false);await flush();
    await vi.advanceTimersByTimeAsync(9999);expect(probe).toHaveBeenCalledTimes(6);
    await vi.advanceTimersByTimeAsync(1);expect(probe).toHaveBeenCalledTimes(7);
  });

  it('clears startup retry on hidden and cancels superseded health probes', async () => {
    const {probe,pending}=deferredProbe();
    const publish=vi.fn();
    stop=startModelHealthMonitor(()=>state,probe,publish);
    pending[0].resolve(false);await flush();
    visibility('hidden');await vi.advanceTimersByTimeAsync(30000);
    expect(probe).toHaveBeenCalledTimes(1);expect(vi.getTimerCount()).toBe(0);
    visibility('visible');expect(probe).toHaveBeenCalledTimes(2);
    pending[1].resolve(false);await flush();
    state.asyncStatus='interviewing';await vi.advanceTimersByTimeAsync(2000);
    expect(probe).toHaveBeenCalledTimes(2);
    stop();stop=undefined;expect(vi.getTimerCount()).toBe(0);
  });

  it('does not start or wake the health timer while hidden, probes once on foreground, and cancels stale hidden results', async () => {
    visibility('hidden');
    const { probe, pending } = deferredProbe();
    const publish = vi.fn();
    stop = startModelHealthMonitor(() => state, probe, publish);
    await vi.advanceTimersByTimeAsync(75000);
    expect(probe).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    visibility('visible');
    visibility('visible');
    expect(probe).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    visibility('hidden');
    expect(pending[0].signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(50000);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    visibility('visible');
    expect(probe).toHaveBeenCalledTimes(2);
    pending[1].resolve(true);
    await flush();
    pending[0].resolve(false);
    await flush();
    expect(publish.mock.calls).toEqual([[true]]);
    await vi.advanceTimersByTimeAsync(25000);
    expect(probe).toHaveBeenCalledTimes(3);
  });

  it('does not infer loopback health from navigator offline and immediately rechecks actual health once per reconnection', async () => {
    navigatorState.onLine = false;
    const { probe, pending } = deferredProbe();
    const publish = vi.fn();
    stop = startModelHealthMonitor(() => state, probe, publish);
    expect(probe).toHaveBeenCalledTimes(1);
    pending[0].resolve(true);
    await flush();
    expect(publish.mock.calls).toEqual([[true]]);
    await vi.advanceTimersByTimeAsync(25000);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(pending[1].signal.aborted).toBe(false);

    connectivity(true);
    expect(probe).toHaveBeenCalledTimes(3);
    expect(pending[1].signal.aborted).toBe(true);
    pending[1].resolve(false);
    await flush();
    expect(publish.mock.calls).toEqual([[true]]);
    pending[2].resolve(true);
    await flush();
    connectivity(true);
    expect(probe).toHaveBeenCalledTimes(3);
    connectivity(false);
    expect(publish.mock.calls).toEqual([[true], [true]]);
    connectivity(true);
    expect(probe).toHaveBeenCalledTimes(4);
    pending[3].resolve(false);
    await flush();
    expect(publish.mock.calls).toEqual([[true], [true], [false]]);
    await vi.advanceTimersByTimeAsync(24999);
    expect(probe).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(probe).toHaveBeenCalledTimes(5);
  });

  it('suppresses overlapping or interviewing polls and ignores results superseded by a health revision', async () => {
    const { probe, pending } = deferredProbe();
    const publish = vi.fn();
    stop = startModelHealthMonitor(() => state, probe, publish);
    await vi.advanceTimersByTimeAsync(25000);
    expect(probe).toHaveBeenCalledTimes(1);
    state.asyncStatus = 'interviewing';
    pending[0].resolve(false);
    await flush();
    connectivity(false);
    connectivity(true);
    await vi.advanceTimersByTimeAsync(25000);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(publish).not.toHaveBeenCalled();

    state.asyncStatus = 'idle';
    await vi.advanceTimersByTimeAsync(25000);
    expect(probe).toHaveBeenCalledTimes(2);
    state.modelHealthRevision++;
    pending[1].resolve(false);
    await flush();
    expect(publish).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(25000);
    pending[2].resolve(true);
    await flush();
    expect(publish.mock.calls).toEqual([[true]]);
  });

  it('defers hidden reconnection until visible and removes listeners, timer and request on cleanup', async () => {
    const { probe, pending } = deferredProbe();
    const publish = vi.fn();
    stop = startModelHealthMonitor(() => state, probe, publish);
    visibility('hidden');
    connectivity(false);
    connectivity(true);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(pending[0].signal.aborted).toBe(true);
    visibility('visible');
    expect(probe).toHaveBeenCalledTimes(2);
    stop();
    stop = undefined;
    expect(pending[1].signal.aborted).toBe(true);
    pending.forEach(attempt => attempt.resolve(true));
    await flush();
    visibility('visible');
    connectivity(false);
    connectivity(true);
    await vi.advanceTimersByTimeAsync(75000);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    expect(publish).not.toHaveBeenCalled();
  });
});
