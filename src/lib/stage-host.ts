import type { StageCallbacks, StageController, StagePresentation } from '@/lib/stage';
import type { AnchorId, CastManifest, RenderMode } from '@/types/game';
import { createStillSwap, stillFrames } from '@/lib/stage-stills';

type Layout = Parameters<StageController['setLayout']>[0];
type StageFactory = typeof import('@/lib/stage').makeStage;
type StageModule = { makeStage: StageFactory };

export type StageHost = Pick<StageController, 'updatePresentation' | 'setLayout' | 'setRenderMode' | 'dispose'>;

interface StageHostOptions {
  initialMode: RenderMode;
  initialPresentation: StagePresentation;
  loadStage?: () => Promise<StageModule>;
  loadManifest?: (signal: AbortSignal) => Promise<CastManifest>;
}

export function preferredStageMode(search: string): RenderMode {
  return new URLSearchParams(search).get('render') === 'static' ? 'static' : '3d';
}

async function fetchManifest(signal: AbortSignal): Promise<CastManifest> {
  const response = await fetch('/cast/manifest.json', { signal });
  if (!response.ok) throw new Error(`Manifest HTTP ${response.status}`);
  return await response.json() as CastManifest;
}

export function createStageHost(element: HTMLElement, callbacks: StageCallbacks, options: StageHostOptions): StageHost {
  const loadStage = options.loadStage ?? (() => import('@/lib/stage'));
  const loadManifest = options.loadManifest ?? fetchManifest;
  const still = createStillSwap([...element.querySelectorAll<HTMLImageElement>('.fallback-frame')],
    () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

  let preferred = options.initialMode;
  let presentation = options.initialPresentation;
  let activeAnchor: AnchorId = 'establishing';
  let layout: Layout = {};
  let stage: StageController | null = null;
  let pending: AbortController | null = null;
  let moduleLoad: Promise<StageModule> | null = null;
  let disposed = false;

  function showStill(instant = false) {
    if (disposed || stage) return;
    if (presentation.route !== 'cast') activeAnchor = presentation.route;
    still.show(stillFrames(activeAnchor, presentation.route === 'cast' ? null : presentation.character), instant);
  }

  function enterStill(reason: string) {
    if (disposed) return;
    element.classList.remove('webgl-active');
    element.classList.add('static-active');
    callbacks.onHover?.(null, 0, 0);
    callbacks.onMode?.('static', reason);
    showStill(true);
  }

  function getStageModule() {
    if (!moduleLoad) {
      const loading = loadStage();
      moduleLoad = loading;
      void loading.catch(() => { if (moduleLoad === loading) moduleLoad = null; });
    }
    return moduleLoad;
  }

  function beginGraphics() {
    if (disposed || stage || pending || preferred !== '3d') return;
    const attempt = new AbortController();
    pending = attempt;
    callbacks.onProgress?.('Preparing 3D renderer…');

    void (async () => {
      try {
        const [module, manifest] = await Promise.all([getStageModule(), loadManifest(attempt.signal)]);
        if (disposed || pending !== attempt || attempt.signal.aborted || preferred !== '3d') return;

        // One owner at a time for the shared fallback images; makeStage retains all GPU decisions.
        still.cancel();
        stage = module.makeStage(element, manifest, callbacks);
        if (presentation.route === 'cast') stage.select(activeAnchor);
        void stage.updatePresentation(presentation);
        stage.setLayout(layout);
        stage.setRenderMode('3d');
      } catch (error) {
        if (disposed || pending !== attempt || attempt.signal.aborted || preferred !== '3d') return;
        attempt.abort();
        stage?.dispose();
        stage = null;
        console.warn('Stage init failed:', error);
        enterStill('3D room unavailable');
        callbacks.onProgress?.('3D room unavailable. Choose 3D to retry.');
      } finally {
        if (pending === attempt) pending = null;
      }
    })();
  }

  function setRenderMode(mode: RenderMode) {
    if (disposed) return;
    preferred = mode;
    if (stage) {
      stage.setRenderMode(mode);
    } else if (mode === 'static') {
      const abandoned = pending;
      pending = null;
      abandoned?.abort();
      callbacks.onProgress?.('');
      enterStill('Still view');
    } else {
      beginGraphics();
    }
  }

  function updatePresentation(next: StagePresentation): Promise<void> {
    if (disposed) return Promise.resolve();
    presentation = next;
    if (stage) return stage.updatePresentation(next);
    showStill();
    return Promise.resolve();
  }

  function setLayout(next: Layout) {
    if (disposed) return;
    layout = { ...layout, ...next };
    stage?.setLayout(layout);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    pending?.abort();
    pending = null;
    still.cancel();
    stage?.dispose();
    stage = null;
  }

  showStill(true);
  if (preferred === 'static') enterStill('Still view');
  else beginGraphics();
  return { updatePresentation, setLayout, setRenderMode, dispose };
}
