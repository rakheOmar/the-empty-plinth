import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStage } from '@/lib/stage';
import type { CastManifest } from '@/types/game';

const state = vi.hoisted(() => ({
  load: vi.fn(),
  actorFetch: vi.fn(),
  roomFetch: vi.fn(),
  roomParse: vi.fn(),
  scene: null as any,
  camera: null as THREE.Camera | null,
  render: vi.fn(),
  size: vi.fn(),
  tick: null as ((time: number) => void) | null,
  dispose: vi.fn(),
  frameResize: null as (() => void) | null,
  canvasEvents: new Map<string, (event: any) => void>(),
  windowEvents: new Map<string, (event: any) => void>(),
  timeouts: new Map<number, () => void>(),
  timeoutSeq: 0,
}));
vi.mock('three', async (importOriginal) => {
  const real = await importOriginal<typeof THREE>();
  return {
    ...real,
    WebGLRenderer: class {
      shadowMap = {};
      setPixelRatio() {}
      setSize(...args: unknown[]) { state.size(...args); }
      compile() {}
      render(scene: THREE.Scene, camera: THREE.Camera) { state.scene = scene; state.camera = camera; state.render(); }
      setAnimationLoop(callback: ((time: number) => void) | null) { state.tick = callback; }
      dispose() { state.dispose(); }
    },
    PMREMGenerator: class { constructor() { throw new Error('No GPU'); } },
  };
});
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class { parseAsync(bytes: ArrayBuffer, path: string) { return path === '/assets/' ? state.roomParse(bytes,path) : state.load(new TextDecoder().decode(bytes)); } },
}));
vi.mock('three/addons/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: class { dispose() {} },
}));

function room() {
  const scene = new THREE.Group();
  const seat = new THREE.Group();
  seat.name = 'witness_seat_anchor';
  scene.add(seat);
  for (const [name, x] of [['establishing', 0], ['witness', 0], ['evidence', -1.8]] as const) {
    const camera = new THREE.PerspectiveCamera(30, 1, .025, 80);
    camera.name = `Camera_${name}`;
    camera.position.set(0, .5, 3);
    camera.lookAt(x, .5, 0);
    scene.add(camera);
  }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  mesh.position.set(-5, -5, -5);
  scene.add(mesh);
  return { scene, mesh, animations: [] };
}

function model(name: string, animated = true) {
  const scene = new THREE.Group();
  scene.name = name;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.5), new THREE.MeshBasicMaterial());
  mesh.morphTargetDictionary = { Guarded: 0, Polite: 1 };
  mesh.morphTargetInfluences = [0, 0];
  scene.add(mesh);
  const track = new THREE.NumberKeyframeTrack('.position[x]', [0, 1, 2], animated ? [0, .02, 0] : [0, 0, 0]);
  return { scene, mesh, animations: [new THREE.AnimationClip('Idle', 2, [track])] };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

const manifest: CastManifest = {
  characterAssets: (['arthur', 'june', 'sato'] as const).flatMap(character =>
    (['mobile', 'desktop'] as const).map(tier => ({ character, tier, path: `${character}-${tier}.glb` })),
  ),
  separateProp: { path: 'mug.glb' },
};

function setup(mobile = true, reduced = true) {
  const viewport = { width: mobile ? 390 : 980, height: 840, reduced };
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('navigator', { deviceMemory: 8 });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') ? viewport.width <= 767 : viewport.reduced }));
  vi.stubGlobal('window', { get innerWidth(){return viewport.width}, get innerHeight(){return viewport.height}, addEventListener(name:string,handler:(event:any)=>void) {state.windowEvents.set(name,handler)}, removeEventListener(name:string) {state.windowEvents.delete(name)}, setTimeout(cb: () => void) {const id=++state.timeoutSeq;state.timeouts.set(id,cb);return id}, clearTimeout(id:number) {state.timeouts.delete(id)} });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
  vi.stubGlobal('ResizeObserver', class { constructor(cb:()=>void) { state.frameResize=cb } observe() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => path.includes('/assets/desk-') ? state.roomFetch(path,init) : path.startsWith('/cast/') ? state.actorFetch(path,init) : { ok: false }));
  const classes = new Set<string>();
  const canvas = { getContext: () => ({}),style:{cursor:''}, addEventListener(name:string,handler:(event:any)=>void) {state.canvasEvents.set(name,handler)}, removeEventListener(name:string) {state.canvasEvents.delete(name)} };
  const element = {
    get clientWidth(){return viewport.width}, get clientHeight(){return viewport.height},
    querySelector: () => canvas, querySelectorAll: () => [],
    classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
  };
  const live = deferred<void>();
  const progress: string[] = [];
  const modes: string[] = [];
  const stage = makeStage(element as unknown as HTMLElement, manifest, {
    onMode: mode => { modes.push(mode); if (mode === '3d') live.resolve(); },
    onProgress: text => progress.push(text),
  });
  return { stage, progress, modes, live, viewport };
}

async function boot(mobile = true, reduced = true) {
  const result=setup(mobile,reduced);
  await result.live.promise;
  return result;
}

const active = (id: string) => state.scene?.getObjectByName(`character_${id}`) as THREE.Group | undefined;
const requests = (path: string) => (path.includes('/assets/desk-') ? state.roomFetch : state.actorFetch).mock.calls.filter(([arg]) => arg === path).length;
const parsed = (path: string) => state.load.mock.calls.filter(([arg]) => arg === path).length;
const actorResponse = (path: string) => new Response(new TextEncoder().encode(path));
const roomResponse = () => new Response(new Uint8Array([1,2,3]),{headers:{'Content-Length':'3'}});

beforeEach(() => {
  state.scene = null;
  state.camera = null;
  state.tick = null;
  state.render.mockClear();
  state.size.mockClear();
  state.dispose.mockClear();
  state.timeouts.clear();
  state.canvasEvents.clear();
  state.windowEvents.clear();
  state.load.mockReset();
  state.load.mockImplementation(async (path: string) => model(path));
  state.actorFetch.mockReset();
  state.actorFetch.mockImplementation(async (path: string) => actorResponse(path));
  state.roomFetch.mockReset();
  state.roomFetch.mockImplementation(async () => roomResponse());
  state.roomParse.mockReset();
  state.roomParse.mockImplementation(async () => room());
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('stage identity reuse', () => {
  it.each([true, false])('preserves one group, mug, mixer, expressions and shadows over 30 mode changes (mobile=%s)', async mobile => {
    const { stage } = await boot(mobile);
    const clipAction = vi.spyOn(THREE.AnimationMixer.prototype, 'clipAction');
    const uncacheRoot = vi.spyOn(THREE.AnimationMixer.prototype, 'uncacheRoot');
    await stage.showCharacters(['arthur'], 'desk', 'guarded');
    const group = active('arthur')!;
    const mesh = group.children[0].children[0] as THREE.Mesh;
    const clipActions = clipAction.mock.calls.length;
    expect(clipActions).toBeGreaterThan(0);
    const disposal = vi.spyOn(mesh.geometry, 'dispose');
    const tier = mobile ? 'mobile' : 'desktop';
    for (let i = 0; i < 30; i++) {
      const cast = i % 2 === 0;
      if (!cast) stage.select('witness');
      await stage.showCharacters(['arthur'], cast ? 'cast' : 'desk', cast ? 'neutral' : 'guarded');
      expect(active('arthur')).toBe(group);
      expect(group.children).toHaveLength(2);
      expect(clipAction.mock.calls).toHaveLength(clipActions);
      expect(group.parent?.parent?.name).toBe(cast ? '' : 'witness_seat_anchor');
      expect(group.parent?.rotation.y).toBe(0);
      expect(mesh.morphTargetInfluences?.[0]).toBe(cast ? 0 : 0.6);
      expect(mesh.castShadow).toBe(!mobile);
      expect(active('june')).toBeUndefined();
    }
    expect(requests(`/cast/arthur-${tier}.glb`)).toBe(1);
    expect(requests('/cast/mug.glb')).toBe(1);
    expect(disposal).not.toHaveBeenCalled();
    stage.dispose();
    expect(disposal).toHaveBeenCalledTimes(1);
    expect(uncacheRoot).toHaveBeenCalledTimes(1);
  });

  it('shares an in-flight model across same-ID switches and commits only latest desk mood', async () => {
    const { stage, progress } = await boot();
    const held = deferred<ReturnType<typeof model>>();
    state.load.mockImplementation((path: string) => path.includes('arthur-') ? held.promise : Promise.resolve(model(path)));
    const requestsInFlight = [
      stage.showCharacters(['arthur'], 'cast'),
      stage.showCharacters(['arthur'], 'desk', 'guarded'),
      stage.showCharacters(['arthur'], 'cast'),
      stage.showCharacters(['arthur'], 'desk', 'polite'),
    ];
    const asset = model('arthur');
    held.resolve(asset);
    await Promise.all(requestsInFlight);
    expect(requests('/cast/arthur-mobile.glb')).toBe(1);
    expect(requests('/cast/mug.glb')).toBe(1);
    expect(active('arthur')?.parent?.parent?.name).toBe('witness_seat_anchor');
    expect(asset.mesh.morphTargetInfluences).toEqual([0, 0.55]);
    expect(progress.at(-1)).toBe('');
    stage.dispose();
  });

  it('disposes superseded model results and never attaches the stale identity', async () => {
    const { stage } = await boot();
    const held = deferred<ReturnType<typeof model>>();
    state.load.mockImplementation((path: string) => path.includes('june-') ? held.promise : Promise.resolve(model(path)));
    const old = stage.showCharacters(['june'], 'cast');
    await vi.waitFor(()=>expect(parsed('/cast/june-mobile.glb')).toBe(1));
    await stage.showCharacters(['sato'], 'cast');
    const current = active('sato');
    expect(current).toBeDefined();
    const stale = model('june');
    const discarded = vi.spyOn(stale.mesh.geometry, 'dispose');
    held.resolve(stale);
    await old;
    await vi.waitFor(()=>expect(discarded).toHaveBeenCalledTimes(1));
    expect(active('june')).toBeUndefined();
    expect(active('sato')).toBe(current);
    expect([...state.scene.children].filter((node:THREE.Object3D) => node.getObjectByName('character_sato'))).toHaveLength(1);
    stage.dispose();
  });

  it('aborts the superseded actor transport without parsing it, sharing same-ID requests until replacement', async () => {
    const {stage}=await boot();
    const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
    state.actorFetch.mockImplementation((path:string,init:RequestInit)=>path.includes('june-')?new Promise((_resolve,reject)=>init.signal!.addEventListener('abort',()=>reject(new Error('aborted')))):Promise.resolve(actorResponse(path)));
    const first=stage.showCharacters(['june'],'cast');
    const shared=stage.showCharacters(['june'],'desk','polite');
    expect(requests('/cast/june-mobile.glb')).toBe(1);
    const signal=state.actorFetch.mock.calls.find(([path])=>path==='/cast/june-mobile.glb')![1].signal;
    await stage.showCharacters(['sato'],'cast');
    await Promise.all([first,shared]);
    expect(signal.aborted).toBe(true);
    expect(parsed('/cast/june-mobile.glb')).toBe(0);
    expect(active('sato')).toBeDefined();
    expect(active('june')).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    stage.dispose();
  });

  it('aborts Arthur mug transport on replacement and disposes its already-parsed actor once', async () => {
    const {stage}=await boot();
    const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
    const arthur=model('arthur'), cleaned=vi.spyOn(arthur.mesh.geometry,'dispose');
    state.load.mockImplementation(async path=>path.includes('arthur-')?arthur:model(path));
    state.actorFetch.mockImplementation((path:string,init:RequestInit)=>path.includes('mug.glb')?new Promise((_resolve,reject)=>init.signal!.addEventListener('abort',()=>reject(new Error('aborted')))):Promise.resolve(actorResponse(path)));
    const old=stage.showCharacters(['arthur'],'cast');
    await vi.waitFor(()=>expect(requests('/cast/mug.glb')).toBe(1));
    const signal=state.actorFetch.mock.calls.find(([path])=>path==='/cast/mug.glb')![1].signal;
    await stage.showCharacters(['sato'],'cast');
    await old;
    expect(signal.aborted).toBe(true);
    expect(parsed('/cast/mug.glb')).toBe(0);
    expect(cleaned).toHaveBeenCalledTimes(1);
    expect(active('arthur')).toBeUndefined();
    expect(active('sato')).toBeDefined();
    expect(warn).not.toHaveBeenCalled();
    stage.dispose();
  });

  it('discards an aborted late mug parse separately from Arthur and keeps newer Sato', async () => {
    const {stage}=await boot();
    const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
    const arthur=model('arthur'), arthurCleaned=vi.spyOn(arthur.mesh.geometry,'dispose');
    const delayed=deferred<ReturnType<typeof model>>();
    state.load.mockImplementation(path=>path.includes('mug.glb')?delayed.promise:Promise.resolve(path.includes('arthur-')?arthur:model(path)));
    const old=stage.showCharacters(['arthur'],'cast');
    await vi.waitFor(()=>expect(parsed('/cast/mug.glb')).toBe(1));
    await stage.showCharacters(['sato'],'cast');
    await old;
    const current=active('sato');
    expect(arthurCleaned).toHaveBeenCalledTimes(1);
    const mug=model('mug'), mugCleaned=vi.spyOn(mug.mesh.geometry,'dispose');
    delayed.resolve(mug);
    await vi.waitFor(()=>expect(mugCleaned).toHaveBeenCalledTimes(1));
    expect(arthurCleaned).toHaveBeenCalledTimes(1);
    expect(active('sato')).toBe(current);
    expect(active('arthur')).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    stage.dispose();
  });

  it('keeps the current Arthur actor when the optional mug genuinely fails', async () => {
    const {stage}=await boot();
    const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
    state.load.mockImplementation(async path=>{if(path.includes('mug.glb'))throw new Error('missing prop');return model(path)});
    await stage.showCharacters(['arthur'],'cast');
    expect(active('arthur')?.children).toHaveLength(1);
    expect(warn).toHaveBeenCalledTimes(1);
    stage.dispose();
  });

  it('clears a dropped load and permits a new attempt at the same identity', async () => {
    const { stage, progress } = await boot();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const held = deferred<ReturnType<typeof model>>();
    state.load.mockImplementation((path: string) => path.includes('june-') ? held.promise : Promise.resolve(model(path)));
    const pending = stage.showCharacters(['june'], 'cast');
    await vi.waitFor(()=>expect(parsed('/cast/june-mobile.glb')).toBe(1));
    held.reject(new Error('Connection lost'));
    await pending;
    expect(progress.at(-1)).toBe('');
    expect(active('june')).toBeUndefined();
    state.load.mockImplementation(async path => model(path));
    await stage.showCharacters(['june'], 'cast');
    expect(active('june')).toBeDefined();
    expect(requests('/cast/june-mobile.glb')).toBe(2);
    stage.dispose();
  });

  it('discards an in-flight model when the latest route requires no witness', async () => {
    const { stage, progress } = await boot();
    const held = deferred<ReturnType<typeof model>>();
    state.load.mockImplementation(() => held.promise);
    const pending = stage.showCharacters(['june'], 'cast');
    await vi.waitFor(()=>expect(parsed('/cast/june-mobile.glb')).toBe(1));
    await stage.showCharacters([], 'desk');
    const asset = model('june');
    const discarded = vi.spyOn(asset.mesh.geometry, 'dispose');
    held.resolve(asset);
    await pending;
    expect(active('june')).toBeUndefined();
    await vi.waitFor(()=>expect(discarded).toHaveBeenCalledTimes(1));
    expect(progress.at(-1)).toBe('');
    stage.dispose();
  });
});

describe('stage presentation and lifecycle', () => {
  it('pauses only decorative intro motion while preserving loaded actor, explicit redraws and finite cameras', async () => {
    const { stage, viewport, modes } = await boot(false, false);
    const intro = { route: 'establishing', character: null, mood: 'neutral', board: {}, introMotionPaused: true } as const;
    await stage.updatePresentation(intro);
    let t=performance.now()+16;
    state.tick?.(t);
    state.render.mockClear();
    const before = state.camera!.position.clone();
    state.windowEvents.get('pointermove')?.({clientX: 20, clientY: 300});
    state.tick?.(t+=16);
    state.tick?.(t+=16);
    expect(state.render).not.toHaveBeenCalled();
    expect(state.camera!.position).toEqual(before);
    await stage.updatePresentation({...intro,character:'arthur'});
    const mixer = vi.spyOn(THREE.AnimationMixer.prototype, 'update');
    state.render.mockClear();
    state.tick?.(t+=16);
    const actor = active('arthur');
    expect(actor).toBeTruthy();
    expect(state.render).toHaveBeenCalledTimes(1);
    state.tick?.(t+=16);
    state.tick?.(t+=16);
    expect(state.render).toHaveBeenCalledTimes(1);
    expect(mixer).not.toHaveBeenCalled();
    viewport.width=1024;
    state.frameResize?.();
    state.tick?.(t+=16);
    expect(state.render).toHaveBeenCalledTimes(2);
    expect(active('arthur')).toBe(actor);
    stage.select('evidence');
    t=Math.max(t+1100,performance.now()+1100);
    state.tick?.(t);
    expect(state.render).toHaveBeenCalledTimes(3);
    state.tick?.(t+=16);
    expect(state.render).toHaveBeenCalledTimes(3);
    expect(mixer).not.toHaveBeenCalled();
    await stage.updatePresentation({...intro, route:'evidence', character:'arthur', introMotionPaused:false});
    state.windowEvents.get('pointermove')?.({clientX:20,clientY:300});
    state.tick?.(t+=16);
    state.tick?.(t+=16);
    expect(state.render).toHaveBeenCalledTimes(5);
    expect(mixer).toHaveBeenCalledTimes(2);
    expect(active('arthur')).toBe(actor);
    expect(requests('/cast/arthur-desktop.glb')).toBe(1);
    expect(requests('/cast/mug.glb')).toBe(1);
    expect(modes.at(-1)).toBe('3d');
    stage.dispose();
  });

  it('renders constant cast pose on change, not on every idle tick', async () => {
    const { stage, viewport } = await boot(false, false);
    state.load.mockImplementation(async path => model(path, false));
    const presentation = { route: 'cast', character: 'arthur', mood: 'neutral', board: {} } as const;
    await stage.updatePresentation(presentation);
    const t = performance.now();
    state.render.mockClear();
    state.tick?.(t + 16);
    expect(state.render).toHaveBeenCalledTimes(1);
    await stage.updatePresentation({ ...presentation, board: {} });
    state.tick?.(t + 32);
    state.tick?.(t + 48);
    expect(state.render).toHaveBeenCalledTimes(1);
    state.canvasEvents.get('pointerdown')?.({ pointerId: 1, clientX: 0 });
    state.canvasEvents.get('pointermove')?.({ clientX: 24 });
    const container = active('arthur')!.parent!;
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(true));
    state.tick?.(t + 64);
    expect(state.render).toHaveBeenCalledTimes(2);
    viewport.width = 1100;
    state.frameResize?.();
    state.tick?.(t + 80);
    expect(state.render).toHaveBeenCalledTimes(3);
    expect(requests('/cast/arthur-desktop.glb')).toBe(1);
    stage.dispose();
  });

  it('pauses only the offscreen low-power witness and resumes when the camera reveals it', async () => {
    const { stage, viewport } = await boot(true, false);
    await stage.updatePresentation({route:'evidence',character:'arthur',mood:'neutral',board:{}});
    let t=performance.now()+1100;
    state.tick?.(t);
    state.render.mockClear();
    state.tick?.(t+=16);
    state.tick?.(t+=16);
    expect(state.render).not.toHaveBeenCalled();
    viewport.width=1200;
    viewport.height=600;
    state.frameResize?.();
    const container = active('arthur')!.parent!;
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(true));
    state.tick?.(t+=16);
    state.render.mockClear();
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(true));
    state.tick?.(t+=16);
    expect(state.render).toHaveBeenCalledTimes(1);
    viewport.width=390;
    viewport.height=840;
    state.frameResize?.();
    await stage.updatePresentation({route:'witness',character:'arthur',mood:'neutral',board:{}});
    t=Math.max(t+500,performance.now()+500);
    state.tick?.(t);
    state.render.mockClear();
    state.tick?.(t+16);
    expect(state.render).toHaveBeenCalledTimes(1);
    viewport.reduced=true;
    state.render.mockClear();
    state.tick?.(t+32);
    expect(state.render).not.toHaveBeenCalled();
    viewport.reduced=false;
    state.tick?.(t+48);
    expect(state.render).toHaveBeenCalledTimes(1);
    stage.dispose();
  });

  it.each([true, false])('omits only the offscreen low-power character during a dirty render (reduced=%s)', async reduced => {
    const { stage } = await boot(true, reduced);
    const presentation = { route: 'evidence', character: 'arthur', mood: 'neutral', board: {} } as const;
    await stage.updatePresentation(presentation);
    let t = performance.now() + 1100;
    state.tick?.(t);
    state.tick?.(t += 16);
    const character = active('arthur')!;
    const container = character.parent!;
    const seat = container.parent!;
    const mesh = character.children[0].children[0] as THREE.Mesh;
    const animation = vi.spyOn(THREE.AnimationMixer.prototype, 'update');

    state.render.mockClear();
    await stage.updatePresentation({ ...presentation, mood: 'guarded' });
    state.render.mockImplementationOnce(() => {
      expect(container.visible).toBe(false);
      expect(container.parent).toBe(seat);
      expect(seat.visible).toBe(true);
      expect(character.visible).toBe(true);
      expect(mesh.morphTargetInfluences?.[0]).toBe(.6);
    });
    state.tick?.(t += 16);
    expect(state.render).toHaveBeenCalledTimes(1);
    expect(container.visible).toBe(true);
    expect(animation).not.toHaveBeenCalled();
    state.tick?.(t += 16);
    expect(state.render).toHaveBeenCalledTimes(1);

    await stage.updatePresentation({ ...presentation, mood: 'polite' });
    state.render.mockImplementationOnce(() => {
      expect(container.visible).toBe(false);
      throw new Error('Render failure');
    });
    expect(() => state.tick?.(t += 16)).toThrow('Render failure');
    expect(container.visible).toBe(true);
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(false));
    state.tick?.(t += 16);
    expect(container.visible).toBe(true);

    await stage.updatePresentation({ ...presentation, route: 'witness', mood: 'neutral' });
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(true));
    t = Math.max(t + 16, performance.now() + 100);
    state.tick?.(t);
    expect(container.visible).toBe(true);
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(true));
    await stage.updatePresentation({ ...presentation, route: 'witness', mood: 'guarded' });
    state.tick?.(t += 500);
    expect(container.visible).toBe(true);
    expect(active('arthur')).toBe(character);
    expect(requests('/cast/arthur-mobile.glb')).toBe(1);
    expect(requests('/cast/mug.glb')).toBe(1);
    stage.dispose();
  });

  it('retains the normal timed camera transition until the destination is reached', async () => {
    const { stage, viewport } = await boot(true, true);
    const camera = state.camera as THREE.PerspectiveCamera;
    stage.select('evidence');
    const target = camera.quaternion.clone();
    stage.select('establishing');
    const start = camera.quaternion.clone();
    expect(start.angleTo(target)).toBeGreaterThan(0.01);

    viewport.reduced = false;
    stage.select('evidence');
    const t = performance.now();
    state.tick?.(t + 100);
    const first = camera.quaternion.clone();
    expect(first.angleTo(start)).toBeGreaterThan(0.001);
    expect(first.angleTo(target)).toBeGreaterThan(0.001);
    state.tick?.(t + 250);
    expect(camera.quaternion.angleTo(first)).toBeGreaterThan(0.001);
    expect(camera.quaternion.angleTo(target)).toBeGreaterThan(0.001);
    state.tick?.(t + 1100);
    expect(camera.quaternion.angleTo(target)).toBeLessThan(1e-6);
    stage.dispose();
  });

  it('snaps a running camera transition to its exact destination on the first reduced-motion frame', async () => {
    const { stage, viewport } = await boot(true, true);
    const camera = state.camera as THREE.PerspectiveCamera;
    stage.select('evidence');
    const target = camera.quaternion.clone();
    const targetPosition = camera.position.clone();
    const targetFov = camera.fov;
    stage.select('establishing');
    viewport.reduced = false;
    stage.select('evidence');
    const t = performance.now();
    state.tick?.(t + 100);
    expect(camera.quaternion.angleTo(target)).toBeGreaterThan(0.001);

    viewport.reduced = true;
    state.render.mockClear();
    state.tick?.(t + 116);
    expect(camera.quaternion.angleTo(target)).toBeLessThan(1e-6);
    expect(camera.position.distanceTo(targetPosition)).toBeLessThan(1e-6);
    expect(camera.fov).toBeCloseTo(targetFov, 8);
    expect(state.render).toHaveBeenCalledTimes(1);
    state.tick?.(t + 132);
    state.tick?.(t + 148);
    expect(camera.quaternion.angleTo(target)).toBeLessThan(1e-6);
    expect(state.render).toHaveBeenCalledTimes(1);
    stage.dispose();
  });

  it('stops the renderer loop while still or context lost and honors the chosen mode on restore', async () => {
    const { stage, modes }=await boot();
    expect(state.tick).toBeTypeOf('function');
    stage.setRenderMode('static');
    expect(state.tick).toBeNull();
    stage.setRenderMode('3d');
    expect(state.tick).toBeTypeOf('function');
    state.canvasEvents.get('webglcontextlost')?.({preventDefault() {}});
    expect(state.tick).toBeNull();
    expect(modes.at(-1)).toBe('static');
    stage.setRenderMode('3d');
    expect(state.tick).toBeNull();
    state.canvasEvents.get('webglcontextrestored')?.({});
    expect(state.tick).toBeTypeOf('function');
    expect(modes.at(-1)).toBe('3d');
    stage.setRenderMode('static');
    state.canvasEvents.get('webglcontextlost')?.({preventDefault() {}});
    state.canvasEvents.get('webglcontextrestored')?.({});
    expect(state.tick).toBeNull();
    stage.dispose();
  });

  it('releases the failed room renderer and retries without a page reload', async () => {
    vi.spyOn(console,'warn').mockImplementation(()=>{});
    const dropped=deferred<Response>();
    state.roomFetch.mockImplementation(()=>dropped.promise);
    const {stage,modes,live}=setup();
    dropped.reject(new Error('connection dropped'));
    await vi.waitFor(()=>expect(modes.at(-1)).toBe('static'));
    expect(state.dispose).toHaveBeenCalledTimes(1);
    state.roomFetch.mockImplementation(async()=>roomResponse());
    stage.setRenderMode('3d');
    await live.promise;
    expect(modes.at(-1)).toBe('3d');
    expect(requests('/assets/desk-mobile.glb')).toBe(2);
    stage.dispose();
  });

  it('aborts the timed-out room transfer and starts a fresh independent request', async () => {
    vi.spyOn(console,'warn').mockImplementation(()=>{});
    state.roomFetch.mockImplementationOnce((_path: string, init: RequestInit) => new Promise((_resolve,reject) => init.signal!.addEventListener('abort',()=>reject(new Error('aborted')))));
    const {stage,modes,live}=setup();
    const first=state.roomFetch.mock.calls[0][1].signal;
    const timer=[...state.timeouts.values()][0];
    timer();
    await vi.waitFor(()=>expect(modes.at(-1)).toBe('static'));
    expect(first.aborted).toBe(true);
    expect(state.roomParse).not.toHaveBeenCalled();
    stage.setRenderMode('3d');
    await live.promise;
    const second=state.roomFetch.mock.calls[1][1].signal;
    expect(second).not.toBe(first);
    expect(second.aborted).toBe(false);
    expect(state.roomParse).toHaveBeenCalledTimes(1);
    stage.dispose();
  });

  it('explicit Still cancels pending room transfer, clears progress and permits a fresh 3D choice', async () => {
    const warning=vi.spyOn(console,'warn').mockImplementation(()=>{});
    state.roomFetch.mockImplementationOnce((_path:string,init:RequestInit)=>new Promise((_resolve,reject)=>init.signal!.addEventListener('abort',()=>reject(new Error('aborted')))));
    const {stage,modes,progress,live}=setup();
    const signal=state.roomFetch.mock.calls[0][1].signal;
    stage.setRenderMode('static');
    expect(signal.aborted).toBe(true);
    expect(progress.at(-1)).toBe('');
    expect(modes.at(-1)).toBe('static');
    expect(state.roomParse).not.toHaveBeenCalled();
    stage.setRenderMode('3d');
    await live.promise;
    expect(requests('/assets/desk-mobile.glb')).toBe(2);
    expect(state.roomFetch.mock.calls[1][1].signal).not.toBe(signal);
    expect(modes.at(-1)).toBe('3d');
    expect(warning).not.toHaveBeenCalled();
    stage.dispose();
  });

  it('explicit Still cancels pending initial actor; new selection remains offline until fresh 3D', async () => {
    const warning=vi.spyOn(console,'warn').mockImplementation(()=>{});
    const june=deferred<ReturnType<typeof model>>();
    state.load.mockImplementation(path=>path.includes('june-')?june.promise:Promise.resolve(model(path)));
    const {stage,modes,progress,live}=setup();
    await stage.updatePresentation({route:'cast',character:'june',mood:'neutral',board:{}});
    await vi.waitFor(()=>expect(parsed('/cast/june-mobile.glb')).toBe(1));
    const signal=state.actorFetch.mock.calls.find(([path])=>path==='/cast/june-mobile.glb')![1].signal;
    stage.setRenderMode('static');
    expect(signal.aborted).toBe(true);
    expect(progress.at(-1)).toBe('');
    expect(modes.at(-1)).toBe('static');
    await stage.updatePresentation({route:'cast',character:'sato',mood:'neutral',board:{}});
    expect(requests('/cast/sato-mobile.glb')).toBe(0);
    stage.setRenderMode('3d');
    await live.promise;
    expect(requests('/assets/desk-mobile.glb')).toBe(2);
    expect(requests('/cast/sato-mobile.glb')).toBe(1);
    expect(active('sato')).toBeDefined();
    const stale=model('june'), cleaned=vi.spyOn(stale.mesh.geometry,'dispose');
    june.resolve(stale);
    await vi.waitFor(()=>expect(cleaned).toHaveBeenCalledTimes(1));
    expect(active('june')).toBeUndefined();
    expect(active('sato')).toBeDefined();
    expect(warning).not.toHaveBeenCalled();
    stage.dispose();
  });

  it('aborts a pending room download on disposal without publishing fallback', async () => {
    const warning=vi.spyOn(console,'warn').mockImplementation(()=>{});
    const stopped=deferred<void>();
    state.roomFetch.mockImplementationOnce((_path: string, init: RequestInit) => new Promise((_resolve,reject) => init.signal!.addEventListener('abort',()=>{stopped.resolve();reject(new Error('aborted'));})));
    const {stage,modes,progress}=setup();
    const before=[...progress], beforeModes=[...modes];
    const signal=state.roomFetch.mock.calls[0][1].signal;
    stage.dispose();
    await stopped.promise;
    await new Promise(resolve=>setTimeout(resolve,0));
    expect(signal.aborted).toBe(true);
    expect(state.roomParse).not.toHaveBeenCalled();
    expect(progress).toEqual(before);
    expect(modes).toEqual(beforeModes);
    expect(warning).not.toHaveBeenCalled();
  });

  it('abandons a pending room parse on disposal and discards its late geometry exactly once', async () => {
    const warning=vi.spyOn(console,'warn').mockImplementation(()=>{});
    const late=deferred<ReturnType<typeof room>>();
    state.roomParse.mockImplementation(()=>late.promise);
    const {stage,modes,progress}=setup();
    await vi.waitFor(()=>expect(state.roomParse).toHaveBeenCalledTimes(1));
    const before=[...progress], beforeModes=[...modes];
    const signal=state.roomFetch.mock.calls[0][1].signal;
    stage.dispose();
    expect(signal.aborted).toBe(true);
    expect(state.timeouts.size).toBe(0);
    const stale=room();
    const cleaned=vi.spyOn(stale.mesh.geometry,'dispose');
    late.resolve(stale);
    await vi.waitFor(()=>expect(cleaned).toHaveBeenCalledTimes(1));
    expect(progress).toEqual(before);
    expect(modes).toEqual(beforeModes);
    expect(warning).not.toHaveBeenCalled();
  });

  it('discards a late room result after timeout and preserves a newer successful retry', async () => {
    vi.spyOn(console,'warn').mockImplementation(()=>{});
    const late=deferred<ReturnType<typeof room>>();
    state.roomParse.mockImplementation(()=>late.promise);
    const {stage,modes,live}=setup();
    await vi.waitFor(()=>expect(state.roomParse).toHaveBeenCalledTimes(1));
    expect(state.timeouts.size).toBe(1);
    const timer=[...state.timeouts.values()][0];
    timer();
    await vi.waitFor(()=>expect(modes.at(-1)).toBe('static'));
    const good=room();
    state.roomParse.mockImplementation(async()=>good);
    stage.setRenderMode('3d');
    await live.promise;
    const stale=room();
    const cleanup=vi.spyOn(stale.mesh.geometry,'dispose');
    late.resolve(stale);
    await vi.waitFor(()=>expect(cleanup).toHaveBeenCalledTimes(1));
    expect(state.scene.getObjectById(good.scene.id)).toBe(good.scene);
    expect(state.scene.getObjectById(stale.scene.id)).toBeUndefined();
    stage.dispose();
  });
});

describe('stage startup snapshots and shadow safety', () => {
  it('retains the latest route and actor snapshot supplied while the room is still pending', async () => {
    const held=deferred<ReturnType<typeof room>>();
    state.roomParse.mockImplementation(()=>held.promise);
    const {stage,live}=setup(true,false);
    await stage.updatePresentation({route:'leads',character:'arthur',mood:'neutral',board:{}});
    await stage.updatePresentation({route:'witness',character:'june',mood:'guarded',board:{}});
    held.resolve(room());
    await live.promise;
    expect(active('arthur')).toBeUndefined();
    const june=active('june');
    expect(june).toBeDefined();
    expect(requests('/cast/june-mobile.glb')).toBe(1);
    const mesh=june!.children[0].children[0] as THREE.Mesh;
    expect(mesh.morphTargetInfluences?.[0]).toBe(.6);
    stage.dispose();
  });

  it.each(['current-first','stale-first'] as const)('opens the latest cast actor, not the initial pending actor (%s)', async order => {
    const june=deferred<ReturnType<typeof model>>(), sato=deferred<ReturnType<typeof model>>();
    state.load.mockImplementation(path=>path.includes('june-')?june.promise:path.includes('sato-')?sato.promise:Promise.resolve(model(path)));
    const {stage,modes,progress}=setup(true,false);
    await stage.updatePresentation({route:'cast',character:'june',mood:'neutral',board:{}});
    await vi.waitFor(()=>expect(parsed('/cast/june-mobile.glb')).toBe(1));
    const later=stage.updatePresentation({route:'cast',character:'sato',mood:'neutral',board:{}});
    await vi.waitFor(()=>expect(parsed('/cast/sato-mobile.glb')).toBe(1));
    const stale=model('june'), cleanup=vi.spyOn(stale.mesh.geometry,'dispose'), current=model('sato');
    if(order==='stale-first') {
      june.resolve(stale);
      await vi.waitFor(()=>expect(cleanup).toHaveBeenCalledTimes(1));
      expect(modes).not.toContain('3d');
      expect(progress.at(-1)).toBe('Loading model…');
    }
    sato.resolve(current);
    await later;
    await vi.waitFor(()=>expect(modes.at(-1)).toBe('3d'));
    expect(active('sato')).toBeDefined();
    expect(active('june')).toBeUndefined();
    if(order==='current-first') {
      june.resolve(stale);
      await vi.waitFor(()=>expect(cleanup).toHaveBeenCalledTimes(1));
      expect(active('sato')).toBeDefined();
      expect(modes.at(-1)).toBe('3d');
    }
    stage.dispose();
  });

  it('starts latest actor after two superseded requests and ignores their late failure', async () => {
    const june=deferred<ReturnType<typeof model>>(), sato=deferred<ReturnType<typeof model>>();
    state.load.mockImplementation(path=>path.includes('june-')?june.promise:path.includes('sato-')?sato.promise:Promise.resolve(model(path)));
    const {stage,modes}=setup(true,false);
    await stage.updatePresentation({route:'cast',character:'june',mood:'neutral',board:{}});
    await vi.waitFor(()=>expect(parsed('/cast/june-mobile.glb')).toBe(1));
    const middle=stage.updatePresentation({route:'cast',character:'sato',mood:'neutral',board:{}});
    await vi.waitFor(()=>expect(parsed('/cast/sato-mobile.glb')).toBe(1));
    await stage.updatePresentation({route:'cast',character:'arthur',mood:'neutral',board:{}});
    await vi.waitFor(()=>expect(modes.at(-1)).toBe('3d'));
    const activeArthur=active('arthur');
    expect(activeArthur).toBeDefined();
    june.reject(new Error('stale failed'));
    sato.resolve(model('sato'));
    await middle;
    expect(active('arthur')).toBe(activeArthur);
    expect(active('june')).toBeUndefined();
    expect(active('sato')).toBeUndefined();
    stage.dispose();
  });

  it('retains animated witness rendering on the shadow-enabled desktop tier', async () => {
    const {stage}=await boot(false,false);
    await stage.updatePresentation({route:'evidence',character:'arthur',mood:'neutral',board:{}});
    const t=performance.now()+500;
    state.tick?.(t);
    state.render.mockClear();
    const container = active('arthur')!.parent!;
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(true));
    state.tick?.(t+16);
    state.render.mockImplementationOnce(() => expect(container.visible).toBe(true));
    state.tick?.(t+32);
    expect(state.render).toHaveBeenCalledTimes(2);
    expect(container.visible).toBe(true);
    stage.dispose();
  });
});

describe('witness still lifecycle', () => {
  it('does not request hidden witness GLBs when a ready stage is switched to stills', async () => {
    const { stage } = await boot();
    await stage.updatePresentation({ route: 'witness', character: 'arthur', mood: 'neutral', board: {} });
    stage.setRenderMode('static');
    await stage.updatePresentation({ route: 'witness', character: 'june', mood: 'guarded', board: {} });
    await stage.updatePresentation({ route: 'witness', character: 'sato', mood: 'polite', board: {} });
    expect(requests('/cast/june-mobile.glb')).toBe(0);
    expect(requests('/cast/sato-mobile.glb')).toBe(0);
    stage.setRenderMode('3d');
    await vi.waitFor(() => expect(active('sato')).toBeDefined());
    expect(requests('/cast/sato-mobile.glb')).toBe(1);
    expect(active('arthur')).toBeUndefined();
    const mesh = active('sato')!.children[0].children[0] as THREE.Mesh;
    expect(mesh.morphTargetInfluences).toEqual([0, .55]);
    stage.setRenderMode('static');
    await stage.updatePresentation({ route: 'witness', character: 'sato', mood: 'guarded', board: {} });
    stage.setRenderMode('3d');
    expect(mesh.morphTargetInfluences).toEqual([.6, 0]);
    expect(requests('/cast/sato-mobile.glb')).toBe(1);
    stage.dispose();
  });

  it('falls back on an unavailable witness model and retries only on explicit 3D choice', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { stage, modes } = await boot();
    state.load.mockImplementation(async path => {
      if (path.includes('june-')) throw new Error('Missing witness GLB');
      return model(path);
    });
    const presentation = { route: 'witness', character: 'june', mood: 'neutral', board: {} } as const;
    await stage.updatePresentation(presentation);
    expect(modes.at(-1)).toBe('static');
    expect(requests('/cast/june-mobile.glb')).toBe(1);
    await stage.updatePresentation(presentation);
    expect(requests('/cast/june-mobile.glb')).toBe(1);
    state.load.mockImplementation(async path => model(path));
    stage.setRenderMode('3d');
    await vi.waitFor(() => expect(active('june')).toBeDefined());
    expect(modes.at(-1)).toBe('3d');
    expect(requests('/cast/june-mobile.glb')).toBe(2);
    stage.dispose();
  });
});
