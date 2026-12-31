import { useCallback, useEffect, useMemo, useState } from 'react';
import { prefetchStageAssets, type PrefetchProgress } from '@/lib/asset-prefetch';
import type { ModelStatus } from '@/lib/browser-minico/client';
import { preferredStageMode } from '@/lib/stage-host';
import type { EngineLifecycle } from '@/types/game';

export interface StartupPreloadState {
  stagePrefetch: PrefetchProgress;
  engineLifecycle: EngineLifecycle;
  minicoStatus: ModelStatus;
  hasLocalMinico: boolean;
  overallPercent: number;
  currentActivity: string;
  allReady: boolean;
  canEnter: boolean;
  dismissed: boolean;
  dismiss: () => void;
  getElapsedMs: () => number;
}

const INITIAL_PREFETCH: PrefetchProgress = {
  status: 'idle',
  percent: 0,
  loadedFiles: 0,
  totalFiles: 0,
  currentLabel: 'Waiting to inspect 3D manifest',
};

function describeMinico(status: ModelStatus, hasLocal: boolean): string {
  if (!hasLocal) return 'Using external Minico server';
  switch (status.phase) {
    case 'idle':
      return 'Queued Minico M2.1 ONNX download';
    case 'loading':
      return status.percent < 100
        ? 'Downloading Minico M2.1 model…'
        : 'Preparing WebGPU shader cache…';
    case 'ready':
      return status.saved
        ? 'Minico M2.1 ready (cached on device)'
        : 'Minico M2.1 ready (session memory)';
    case 'error':
      return 'Minico unavailable · Documentary mode remains open';
  }
}

export function useStartupPreload({
  engineLifecycle,
  local,
  modelStatus,
}: {
  engineLifecycle: EngineLifecycle;
  local: { load: () => void } | null;
  modelStatus: ModelStatus;
}): StartupPreloadState {
  const [startedAt] = useState<number>(() => Date.now());
  const [staticInitial] = useState<boolean>(() => preferredStageMode(window.location.search) === 'static');
  const [stagePrefetch, setStagePrefetch] = useState<PrefetchProgress>(() => (
    staticInitial
      ? { status: 'skipped', percent: 100, loadedFiles: 0, totalFiles: 0, currentLabel: 'Still mode · 3D prefetch skipped' }
      : INITIAL_PREFETCH
  ));
  const [dismissed, setDismissed] = useState(false);

  // Immediately start downloading & warming up the browser ONNX model on visit.
  useEffect(() => {
    local?.load();
  }, [local]);

  // Immediately prefetch the matching tier of 3D desk and witness GLBs behind the overlay.
  useEffect(() => {
    if (staticInitial) return;
    const abort = new AbortController();
    void prefetchStageAssets(
      (progress) => {
        if (!abort.signal.aborted) setStagePrefetch(progress);
      },
      abort.signal,
    );
    return () => abort.abort();
  }, [staticInitial]);

  const hasLocalMinico = local !== null;
  const engineReady = engineLifecycle === 'ready';
  const stageDone = stagePrefetch.status === 'ready' || stagePrefetch.status === 'skipped' || stagePrefetch.status === 'error';
  const minicoDone = !hasLocalMinico || modelStatus.phase === 'ready' || modelStatus.phase === 'error';
  const allReady = engineReady && stageDone && minicoDone;
  const canEnter = engineReady || engineLifecycle === 'fatal_error';

  const overallPercent = useMemo(() => {
    const enginePct = engineReady ? 100 : engineLifecycle === 'fatal_error' ? 100 : 25;
    const stagePct = stageDone ? 100 : stagePrefetch.percent;
    const minicoPct = !hasLocalMinico ? 100
      : modelStatus.phase === 'ready' || modelStatus.phase === 'error' ? 100
      : modelStatus.phase === 'loading' ? modelStatus.percent
      : 0;
    // Weight reflects real load time: Minico ONNX dominates first-visit caching.
    return Math.round(enginePct * 0.1 + stagePct * 0.3 + minicoPct * 0.6);
  }, [engineReady, engineLifecycle, stageDone, stagePrefetch.percent, hasLocalMinico, modelStatus]);

  const currentActivity = useMemo(() => {
    if (engineLifecycle === 'fatal_error') return 'Could not open the Blood case engine. Retry loading to continue.';
    if (!engineReady) return 'Starting the Blood case engine and restoring your journal…';
    if (!stageDone) {
      return stagePrefetch.currentLabel
        ? `Prefetching ${stagePrefetch.currentLabel.toLowerCase()}…`
        : 'Prefetching 3D desk and witness models…';
    }
    if (!minicoDone) return describeMinico(modelStatus, hasLocalMinico);
    if (modelStatus.phase === 'error') return 'Case file and scene ready. Minico could not start on this device; documents remain fully playable.';
    return 'Case engine, scene assets, and AI witnesses are ready.';
  }, [engineLifecycle, engineReady, stageDone, stagePrefetch.currentLabel, minicoDone, modelStatus, hasLocalMinico]);

  const dismiss = useCallback(() => {
    setDismissed(true);
  }, []);
  const getElapsedMs = useCallback(() => Date.now() - startedAt, [startedAt]);

  return {
    stagePrefetch,
    engineLifecycle,
    minicoStatus: modelStatus,
    hasLocalMinico,
    overallPercent,
    currentActivity,
    allReady,
    canEnter,
    dismissed,
    dismiss,
    getElapsedMs,
  };
}
