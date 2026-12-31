import { describe, expect, it, vi } from 'vitest';
import { createStageHost, preferredStageMode } from '@/lib/stage-host';
import type { StageController, StagePresentation } from '@/lib/stage';
import type { CastManifest, RenderMode } from '@/types/game';

function frame(visible = false, initial = '') {
  let src = initial;
  const classes = new Set(visible ? ['visible'] : []);
  const attrs = new Map<string, string>();
  const requests: string[] = [];
  const img = {
    onload: null as (() => void) | null, onerror: null as (() => void) | null,
    get src() { return src; }, set src(value: string) { src = value; requests.push(value); },
    alt: '', complete: false, naturalWidth: 0, currentSrc: '',
    getAttribute(name: string) { return name === 'src' ? src : attrs.get(name) ?? null; },
    setAttribute(name: string, value: string) { attrs.set(name, value); },
    removeAttribute(name: string) { attrs.delete(name); },
    classList: {
      contains: (name: string) => classes.has(name),
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
      toggle: (name: string, yes: boolean) => yes ? classes.add(name) : classes.delete(name),
    },
  };
  return { img, requests, attrs, classes };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const manifest: CastManifest = { characterAssets: [] };
const initial: StagePresentation = { route: 'establishing', character: null, mood: 'neutral', board: {} };
const hearing: StagePresentation = { route: 'witness', character: 'june', mood: 'guarded', board: {} };
const analysis: StagePresentation = { route: 'evidence', character: 'sato', mood: 'neutral', board: { '1844-operator': 'another person' } };
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

function setup(mode: RenderMode) {
  const first = frame(true, '/fallback/establishing.webp');
  const second = frame();
  const classes = new Set(['static-active']);
  const element = {
    querySelectorAll: () => [first.img, second.img],
    classList: {
      add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name),
    },
  } as unknown as HTMLElement;
  const stage: StageController = {
    updatePresentation: vi.fn(async () => {}),
    select: vi.fn(),
    showCharacters: vi.fn(async () => {}),
    setLayout: vi.fn(),
    syncBoard: vi.fn(),
    setRenderMode: vi.fn(),
    dispose: vi.fn(),
  };
  const makeStage = vi.fn(() => stage);
  let requestedModule = deferred<{ makeStage: typeof makeStage }>();
  let requestedManifest = deferred<CastManifest>();
  const loadStage = vi.fn(() => requestedModule.promise);
  const loadManifest = vi.fn((_signal: AbortSignal) => requestedManifest.promise);
  const onMode = vi.fn();
  const onProgress = vi.fn();
  const host = createStageHost(element, { onMode, onProgress }, {
    initialMode: mode, initialPresentation: initial, loadStage, loadManifest,
  });
  return {
    host, stage, makeStage, loadStage, loadManifest, onMode, onProgress, first, second, classes,
    finish() { requestedModule.resolve({ makeStage }); requestedManifest.resolve(manifest); },
    finishModule() { requestedModule.resolve({ makeStage }); },
    detachManifest() { const old=requestedManifest; requestedManifest=deferred(); return old; },
    failModule() { requestedModule.reject(new Error('chunk request dropped')); },
    failManifest() { requestedManifest.reject(new Error('manifest request dropped')); },
    resetLoad() { requestedModule = deferred(); requestedManifest = deferred(); },
  };
}

describe('deferred stage host', () => {
  it('recognizes only the existing explicit still query', () => {
    expect(preferredStageMode('?render=static')).toBe('static');
    expect(preferredStageMode('')).toBe('3d');
    expect(preferredStageMode('?render=3d')).toBe('3d');
  });

  it('never imports renderer or fetches manifest during initial Still, while still navigation works', async () => {
    const s = setup('static');
    expect(s.loadStage).not.toHaveBeenCalled();
    expect(s.loadManifest).not.toHaveBeenCalled();
    expect(s.onMode).toHaveBeenCalledWith('static', 'Still view');
    await s.host.updatePresentation(hearing);
    expect(s.second.requests).toEqual(['/fallback/witness-june-neutral.webp']);
    s.second.img.onload?.();
    expect(s.second.classes.has('visible')).toBe(true);
    expect(s.second.img.alt).toContain('June Bell');
    await s.host.updatePresentation(analysis);
    expect(s.first.requests).toEqual(['/fallback/evidence.webp']);
    s.first.img.onload?.();
    expect(s.first.classes.has('visible')).toBe(true);
    s.host.setRenderMode('static');
    expect(s.loadStage).not.toHaveBeenCalled();
    expect(s.loadManifest).not.toHaveBeenCalled();
    expect(s.makeStage).not.toHaveBeenCalled();
    s.host.dispose();
  });

  it('starts renderer and manifest together only when 3D requested; retains latest presentation/layout while loading', async () => {
    const s = setup('static');
    s.host.setRenderMode('3d');
    s.host.setRenderMode('3d');
    expect(s.loadStage).toHaveBeenCalledTimes(1);
    expect(s.loadManifest).toHaveBeenCalledTimes(1);
    expect(s.makeStage).not.toHaveBeenCalled();
    await s.host.updatePresentation(hearing);
    const oldPendingStill = s.second.img.onload!;
    await s.host.updatePresentation(analysis);
    s.host.setLayout({ collapsed: false, sheetHeight: 250 });
    s.host.setLayout({ sheetHeight: 320 });
    s.finish();
    await settle();
    expect(s.makeStage).toHaveBeenCalledTimes(1);
    expect(s.stage.updatePresentation).toHaveBeenCalledWith(analysis);
    expect(s.stage.setLayout).toHaveBeenCalledWith({ collapsed: false, sheetHeight: 320 });
    expect(s.stage.setRenderMode).toHaveBeenCalledWith('3d');
    oldPendingStill();
    expect(s.second.classes.has('visible')).toBe(false);
    s.host.setRenderMode('static');
    s.host.setRenderMode('3d');
    expect(s.stage.setRenderMode).toHaveBeenCalledWith('static');
    expect(s.loadManifest).toHaveBeenCalledTimes(1);
    s.host.dispose(); s.host.dispose();
    expect(s.stage.dispose).toHaveBeenCalledTimes(1);
  });

  it('begins default 3D load immediately, but a still request during the load prevents stage creation', async () => {
    const s = setup('3d');
    expect(s.loadStage).toHaveBeenCalledTimes(1);
    expect(s.loadManifest).toHaveBeenCalledTimes(1);
    s.host.setRenderMode('static');
    expect(s.loadManifest.mock.calls[0][0].aborted).toBe(true);
    await s.host.updatePresentation(hearing);
    s.finish();
    await settle();
    expect(s.makeStage).not.toHaveBeenCalled();
    expect(s.onMode).toHaveBeenLastCalledWith('static', 'Still view');
    s.resetLoad();
    s.host.setRenderMode('3d');
    s.finish();
    await settle();
    expect(s.makeStage).toHaveBeenCalledTimes(1);
    expect(s.stage.updatePresentation).toHaveBeenCalledWith(hearing);
    s.host.dispose();
  });

  it('cancels old manifest and starts fresh on explicit retry without duplicating the renderer import', async () => {
    const s = setup('3d');
    const first=s.loadManifest.mock.calls[0][0];
    const old=s.detachManifest();
    s.host.setRenderMode('static');
    expect(first.aborted).toBe(true);
    s.host.setRenderMode('3d');
    s.host.setRenderMode('3d');
    expect(s.loadStage).toHaveBeenCalledTimes(1);
    expect(s.loadManifest).toHaveBeenCalledTimes(2);
    expect(s.loadManifest.mock.calls[1][0].aborted).toBe(false);
    s.finish();
    await settle();
    expect(s.makeStage).toHaveBeenCalledTimes(1);
    old.resolve(manifest);
    await settle();
    expect(s.makeStage).toHaveBeenCalledTimes(1);
    s.host.dispose();
  });

  for (const failure of ['module', 'manifest'] as const) {
    it(`keeps the actual still usable after a dropped ${failure} request and retries on 3D selection`, async () => {
      const s = setup('3d');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        await s.host.updatePresentation(hearing);
        if (failure === 'module') s.failModule();
        else { s.finishModule(); s.failManifest(); }
        await settle();
        expect(s.makeStage).not.toHaveBeenCalled();
        expect(s.onMode).toHaveBeenLastCalledWith('static', '3D room unavailable');
        expect(s.onProgress).toHaveBeenLastCalledWith('3D room unavailable. Choose 3D to retry.');
        s.second.img.onload?.();
        expect(s.second.img.alt).toContain('June Bell');
        s.resetLoad();
        s.host.setRenderMode('3d');
        s.finish();
        await settle();
        expect(s.loadStage).toHaveBeenCalledTimes(failure === 'module' ? 2 : 1);
        expect(s.loadManifest).toHaveBeenCalledTimes(2);
        expect(s.makeStage).toHaveBeenCalledTimes(1);
        expect(s.stage.updatePresentation).toHaveBeenCalledWith(hearing);
      } finally { warn.mockRestore(); s.host.dispose(); }
    });
  }

  it('aborts manifest and ignores late renderer completion on disposal, including strict remount cleanup', async () => {
    const s = setup('3d');
    const signal = s.loadManifest.mock.calls[0][0];
    const modes = s.onMode.mock.calls.length;
    s.host.dispose();
    expect(signal.aborted).toBe(true);
    s.finish();
    await settle();
    expect(s.makeStage).not.toHaveBeenCalled();
    expect(s.onMode.mock.calls).toHaveLength(modes);
  });

  it('preserves the last desk anchor when choosing 3D from cast, never labels another witness as the viewed cast', async () => {
    const s = setup('static');
    await s.host.updatePresentation(hearing);
    await s.host.updatePresentation({ ...hearing, route: 'cast', character: 'tom' });
    expect(s.second.requests.at(-1)).toBe('/fallback/witness.webp');
    s.host.setRenderMode('3d');
    s.finish();
    await settle();
    expect(s.stage.select).toHaveBeenCalledWith('witness');
    expect(s.stage.updatePresentation).toHaveBeenCalledWith(expect.objectContaining({ route: 'cast', character: 'tom' }));
    s.host.dispose();
  });
});
