import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AnchorId,
  BoardPlacements,
  CastId,
  CastManifest,
  CharacterMood,
  NavRoute,
  RenderMode,
} from '@/types/game';
import { SLOT_COLS, SLOT_ROWS } from '@/lib/constants';

import { ANCHOR_LABELS, ANCHOR_NAMES, assetURL, isAnchorId, parseAnchorName } from '@/lib/stage-assets';
import { createCharacterAnimation, type CharacterAnimation } from '@/lib/stage-animations';
import { discard } from '@/lib/stage-resources';
import { createStillSwap, stillFrames } from '@/lib/stage-stills';

const REDUCED = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const blenderToThree = (p: [number, number, number]) => new THREE.Vector3(p[0], p[2], -p[1]);
const FALLBACK_SEAT_POS = new THREE.Vector3(0.9, 0, -1.35);

interface CameraPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  fov: number;
}

interface BoardMeta {
  first_slot_world_x?: number;
  slot_spacing_x_m?: number;
  first_slot_world_y?: number;
  slot_spacing_y_m?: number;
}

interface AnchorsJson {
  anchors?: Record<string, { position?: [number, number, number]; target?: [number, number, number]; fov?: number }>;
  [key: string]: unknown;
}

async function downloadGLB(path: string, signal: AbortSignal, progress?: (loaded: number, total: number) => void): Promise<ArrayBuffer> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`Model HTTP ${response.status}`);
  const total = Number(response.headers.get('X-File-Size') ?? (response.headers.get('Content-Encoding') ? '' : response.headers.get('Content-Length')));
  if (!progress || !response.body || !Number.isFinite(total) || total <= 0 || typeof TransformStream === 'undefined' || typeof response.body.pipeThrough !== 'function') return response.arrayBuffer();
  let loaded = 0;
  const stream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      progress(loaded, total);
      controller.enqueue(chunk);
    },
  }));
  return new Response(stream).arrayBuffer();
}

export interface StageCallbacks {
  onAnchor?: (id: AnchorId) => void;
  onProgress?: (message: string) => void;
  onMode?: (mode: RenderMode, reason: string) => void;
  onHover?: (label: string | null, x: number, y: number, changed?: boolean) => void;
}

export interface StagePresentation {
  route: NavRoute;
  character: CastId | null;
  mood: CharacterMood;
  board: BoardPlacements;
  introMotionPaused?: boolean;
}

export interface StageController {
  updatePresentation(presentation: StagePresentation): Promise<void>;
  select(id: string): void;
  showCharacters(ids: CastId[], mode?: 'desk' | 'cast', mood?: CharacterMood): Promise<void>;
  setLayout(layout: { collapsed?: boolean; sheetHeight?: number }): void;
  syncBoard(board: BoardPlacements): void;
  setRenderMode(target: RenderMode): void;
  dispose(): void;
}

function createStudioTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(256, 210, 20, 256, 256, 360);
    g.addColorStop(0, '#44413c');
    g.addColorStop(0.55, '#2b2926');
    g.addColorStop(1, '#191817');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 120);
    g.addColorStop(0, 'rgba(0,0,0,0.48)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(c);
}

function applyExpression(root: THREE.Object3D | null, mood: CharacterMood): void {
  if (!root) return;
  const target: Record<string, number> =
    {
      neutral: {},
      polite: { Polite: 0.55, Listening: 0.35, Open: 0.3 },
      guarded: { Guarded: 0.6 },
      concession: { Concession: 0.72, Open: 0.35 },
    }[mood] ?? {};

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
    for (const [name, idx] of Object.entries(mesh.morphTargetDictionary)) {
      if (name === 'Blink.L' || name === 'Blink.R') continue;
      mesh.morphTargetInfluences[idx] = target[name] ?? 0;
    }
  });
}

export function makeStage(
  stageEl: HTMLElement,
  manifest: CastManifest,
  callbacks: StageCallbacks = {},
): StageController {
  const {
    onAnchor = () => {},
    onProgress = () => {},
    onMode = () => {},
    onHover = () => {},
  } = callbacks;

  const modelByTier = new Map(
    manifest.characterAssets.map((asset) => [`${asset.character}:${asset.tier}`, asset]),
  );

  const canvas = stageEl.querySelector('canvas');
  const images = [...stageEl.querySelectorAll<HTMLImageElement>('.fallback-frame')];
  const stillSwap = createStillSwap(images, REDUCED);

  let activeAnchor: AnchorId = 'establishing';
  let viewMode: 'desk' | 'cast' = 'desk';
  let staticMode = true;
  let phase: 'idle' | 'loading' | 'room-ready' | 'ready' | 'disposed' = 'idle';
  let preferredMode: RenderMode = new URLSearchParams(location.search).get('render') === 'static' ? 'static' : '3d';
  let contextLost = false;
  let animationLoopRunning = false;
  const roomReady = () => phase === 'room-ready' || phase === 'ready';
  const isDisposed = () => phase === 'disposed';
  let panelCollapsed = false;
  let introMotionPaused = false;
  let sheetOffsetPx = 0;
  let lastHoverId: AnchorId | null = null;

  const isMobileScreen = () => matchMedia('(max-width: 767px)').matches;
  const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const lowPower = isMobileScreen() || (typeof deviceMemory === 'number' && deviceMemory <= 4);

  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let environmentTarget: THREE.WebGLRenderTarget | null = null;
  let roomGroup: THREE.Group | null = null;
  let seatAnchor: THREE.Object3D | null = null;
  let castBackdrop: THREE.Group | null = null;
  let roomLights: THREE.Light[] = [];
  let studioLights: THREE.Light[] = [];
  let studioBgTex: THREE.CanvasTexture | null = null;
  let activeCharacter: THREE.Group | null = null;
  const characterBounds = new THREE.Box3();
  let boundedCharacter: THREE.Group | null = null;
  let characterOnScreen = true;
  let cullingValid = false;
  const characterFrustum = new THREE.Frustum();
  const cameraClipMatrix = new THREE.Matrix4();
  const characterAnimations = new WeakMap<THREE.Object3D, CharacterAnimation>();
  let activeCharacterIds: CastId[] = [];
  let activeCharacterKey = '';
  let pendingCharacterLoad: Promise<void> | null = null;
  let characterAbort: AbortController | null = null;
  let wakeCharacterStartup: (() => void) | null = null;
  let anchorAbort: AbortController | null = null;
  let roomAttempt: { controller: AbortController; timeout: number } | null = null;
  let characterMood: CharacterMood = 'neutral';
  let renderedMood: CharacterMood | null = null;
  let characterRequestId = 0;
  let transition: {
    start: number;
    duration: number;
    arcHeight: number;
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
    fov: number;
    dest: CameraPose;
  } | null = null;
  let dirty = true;
  let viewOffsetCurrentX = 0;
  let viewOffsetCurrentY = 0;
  let viewOffsetTargetX = 0;
  let viewOffsetTargetY = 0;
  let viewOffsetReady = false;
  let viewOffsetTransition: {
    start: number;
    duration: number;
    fromX: number;
    fromY: number;
  } | null = null;
  let boardState: BoardPlacements = {};
  let boardMeta: BoardMeta = {};
  let castYaw = 0.25;
  let dragStartX: number | null = null;
  let dragStartYaw = 0;
  let slowFrames = 0;
  let lastTick = performance.now();
  let baseCameraFov = 27.1;
  let renderWidth = 0;
  let renderHeight = 0;

  const parallaxTarget = new THREE.Vector2(0, 0);
  const parallaxCurrent = new THREE.Vector2(0, 0);
  const baseCamPos = new THREE.Vector3();
  const baseCamQuat = new THREE.Quaternion();
  const parallaxRight = new THREE.Vector3();
  const parallaxUp = new THREE.Vector3();

  const cams = new Map<AnchorId, CameraPose>();
  const tokenTemplates = new Map<string, THREE.Object3D>();
  const tokenClones = new Map<string, THREE.Object3D>();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const loader = new GLTFLoader();
  const focus = new THREE.Vector3();
  const bounds = new THREE.Box3();
  const roomBg = new THREE.Color('#c8c1b4');
  const roomFog = new THREE.FogExp2(0xd6cfc2, 0.018);

  const refreshStill = (instant = false) => {
    if (!staticMode || isDisposed()) return;
    const character = viewMode === 'desk' ? activeCharacterIds[0] : null;
    stillSwap.show(stillFrames(activeAnchor, character), instant);
  };

  function stopAnimationLoop() {
    if (!animationLoopRunning) return;
    renderer?.setAnimationLoop(null);
    animationLoopRunning = false;
  }

  function startAnimationLoop() {
    if (animationLoopRunning || !renderer || phase !== 'ready' || staticMode || contextLost) return;
    lastTick = performance.now();
    animationLoopRunning = true;
    renderer.setAnimationLoop(tick);
  }

  const enterStatic = (reason: string) => {
    staticMode = true;
    stopAnimationLoop();
    stageEl.classList.remove('webgl-active');
    stageEl.classList.add('static-active');
    onHover(null, 0, 0);
    onMode('static', reason);
    refreshStill(true);
  };

  const enterLive = (reason = '3D ready') => {
    if (phase !== 'ready' || contextLost) return;
    staticMode = false;
    stillSwap.cancel();
    for (const image of images) image.setAttribute('aria-hidden', 'true');
    stageEl.classList.add('webgl-active');
    stageEl.classList.remove('static-active');
    onMode('3d', reason);
    dirty = true;
    slowFrames = 0;
    startAnimationLoop();
  };

  const applyViewOffset = (w: number, h: number, ox: number, oy: number) => {
    if (!camera) return;
    if (Math.abs(ox) < 0.25 && Math.abs(oy) < 0.25) camera.clearViewOffset();
    else camera.setViewOffset(w, h, ox, oy, w, h);
    camera.updateProjectionMatrix();
  };

  const applyResponsiveProjection = (baseFov: number, instantOffset = false) => {
    if (!camera) return;
    const w = stageEl.clientWidth || window.innerWidth;
    const h = stageEl.clientHeight || window.innerHeight;
    const aspect = w / h;
    let fov = baseFov;
    if (aspect < 0.85) {
      fov = Math.min(52, baseFov + (viewMode === 'cast' ? 10 : activeAnchor === 'witness' ? 11 : 16));
    } else if (aspect < 1.25) {
      fov = Math.min(44, baseFov + 5);
    }
    camera.fov = fov;
    camera.aspect = aspect;

    let nextX = 0;
    let nextY = 0;
    if (isMobileScreen() && !panelCollapsed && sheetOffsetPx > 60 && viewMode === 'desk') {
      nextY = Math.min(h * 0.22, sheetOffsetPx * 0.48);
    } else if (
      !isMobileScreen() &&
      !panelCollapsed &&
      viewMode === 'desk' &&
      (activeAnchor === 'establishing' || activeAnchor === 'witness')
    ) {
      nextX = -Math.round(w * 0.12);
    }

    const targetChanged = nextX !== viewOffsetTargetX || nextY !== viewOffsetTargetY;
    viewOffsetTargetX = nextX;
    viewOffsetTargetY = nextY;

    if (instantOffset || !viewOffsetReady || REDUCED()) {
      viewOffsetCurrentX = viewOffsetTargetX;
      viewOffsetCurrentY = viewOffsetTargetY;
      viewOffsetTransition = null;
      viewOffsetReady = true;
    } else if (targetChanged) {
      viewOffsetTransition = {
        start: performance.now(),
        duration: 420,
        fromX: viewOffsetCurrentX,
        fromY: viewOffsetCurrentY,
      };
    }
    applyViewOffset(w, h, viewOffsetCurrentX, viewOffsetCurrentY);
  };

  const frameCast = () => {
    if (!camera || !activeCharacter) return;
    const w = stageEl.clientWidth || window.innerWidth;
    const h = stageEl.clientHeight || window.innerHeight;
    const aspect = w / h;
    bounds.setFromObject(activeCharacter, true);
    bounds.getCenter(focus);
    const height = bounds.max.y - bounds.min.y;
    const width = bounds.max.x - bounds.min.x;
    if (Number.isFinite(height) && height > 0.2) {
      const dist = Math.max(
        height * (aspect < 0.9 ? 2.15 : 1.72),
        width * (aspect < 0.9 ? 2.5 : 1.8),
      );
      baseCamPos.set(focus.x, focus.y + height * 0.08, bounds.max.z + dist);
      camera.position.copy(baseCamPos);
      camera.lookAt(focus.x, focus.y + height * 0.04, focus.z);
      baseCamQuat.copy(camera.quaternion);
      baseCameraFov = aspect < 0.9 ? 34 : 29;
      applyResponsiveProjection(baseCameraFov, true);
      transition = null;
      dirty = true;
    }
  };

  const resize = (force = false) => {
    if (!renderer || !camera) return;
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (!w || !h) return;
    const sizeChanged = w !== renderWidth || h !== renderHeight;
    if (!sizeChanged && !force) return;
    if (sizeChanged) {
      renderer.setSize(w, h, false);
      renderWidth = w;
      renderHeight = h;
    }
    if (viewMode === 'cast') {
      frameCast();
    } else {
      applyResponsiveProjection(baseCameraFov, sizeChanged);
    }
    dirty = true;
  };

  const onViewportResize = () => resize();
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(onViewportResize) : null;
  if (resizeObserver) resizeObserver.observe(stageEl);
  else window.addEventListener('resize', onViewportResize);

  const setCamera = (id: AnchorId, instant = false) => {
    if (!camera || viewMode === 'cast') return;
    const dest = cams.get(id) ?? cams.get('establishing');
    if (!dest) return;
    dirty = true;
    if (instant || REDUCED()) {
      baseCamPos.copy(dest.position);
      baseCamQuat.copy(dest.quaternion);
      camera.position.copy(baseCamPos);
      camera.quaternion.copy(baseCamQuat);
      baseCameraFov = dest.fov;
      applyResponsiveProjection(baseCameraFov, true);
      transition = null;
    } else {
      const dist = baseCamPos.distanceTo(dest.position);
      transition = {
        start: performance.now(),
        duration: THREE.MathUtils.clamp(680 + dist * 220, 680, 1050),
        arcHeight: Math.min(0.075, dist * 0.055),
        pos: baseCamPos.clone(),
        quat: baseCamQuat.clone(),
        fov: baseCameraFov,
        dest,
      };
      applyResponsiveProjection(baseCameraFov, false);
    }
  };

  const applyVisibility = () => {
    if (!scene) return;
    const isCast = viewMode === 'cast';
    scene.background = isCast && studioBgTex ? studioBgTex : roomBg;
    scene.fog = isCast ? null : roomFog;
    if (roomGroup) roomGroup.visible = !isCast;
    if (castBackdrop) castBackdrop.visible = isCast;
    for (const l of roomLights) l.visible = !isCast;
    for (const l of studioLights) l.visible = isCast;
    for (const clone of tokenClones.values()) {
      clone.visible = !isCast && Boolean(clone.userData.active);
    }
    if (activeCharacter) {
      activeCharacter.visible = true;
      if (isCast) {
        if (activeCharacter.parent !== scene) scene.add(activeCharacter);
        activeCharacter.position.set(0, 0, 0);
        activeCharacter.rotation.set(0, castYaw, 0);
      } else if (seatAnchor) {
        if (activeCharacter.parent !== seatAnchor) seatAnchor.add(activeCharacter);
        activeCharacter.position.set(0, 0, 0);
        activeCharacter.rotation.set(0, 0, 0);
      } else {
        if (activeCharacter.parent !== scene) scene.add(activeCharacter);
        activeCharacter.position.copy(FALLBACK_SEAT_POS);
        activeCharacter.rotation.set(0, 0, 0);
      }
      activeCharacter.parent?.updateWorldMatrix(true, false);
      activeCharacter.updateMatrixWorld(true);
      if (isCast) boundedCharacter = null;
      else if (lowPower && boundedCharacter !== activeCharacter) {
        // Authored mobile witness clips move only millimeters; the cached world bound includes a conservative pose margin.
        characterBounds.setFromObject(activeCharacter, true).expandByScalar(0.25);
        boundedCharacter = activeCharacter;
      }
    }
    characterOnScreen = true;
    cullingValid = false;
    dirty = true;
  };

  const syncBoard = (board: BoardPlacements = {}, force = false) => {
    const next = board ?? {};
    if (!force && SLOT_ROWS.every(row => SLOT_COLS.every(col => {
      const slot = `${row}-${col}` as keyof BoardPlacements;
      return boardState[slot] === next[slot];
    }))) return;
    boardState = { ...next };
    dirty = true;
    if (!roomReady() || !scene) return;
    for (const [ri, row] of SLOT_ROWS.entries()) {
      for (const [ci, type] of SLOT_COLS.entries()) {
        const key = `${row}-${type}` as keyof BoardPlacements;
        const value = boardState[key];
        const known = typeof value === 'string' && value !== '' && value !== 'unknown';
        let obj = tokenClones.get(key);
        if (!known) {
          if (obj) {
            obj.userData.active = false;
            obj.visible = false;
          }
          continue;
        }
        const src = tokenTemplates.get(type);
        if (!src) continue;
        if (!obj) {
          obj = src.clone(true);
          obj.name = `anchor_board_token_${key}`;
          scene.add(obj);
          obj.matrix.copy(src.matrixWorld);
          obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
          obj.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(obj);
          const center = box.getCenter(new THREE.Vector3());
          const x = (boardMeta.first_slot_world_x ?? 0.372) + (boardMeta.slot_spacing_x_m ?? 0.278) * ci;
          const y = (boardMeta.first_slot_world_y ?? -0.1315) + (boardMeta.slot_spacing_y_m ?? 0.161) * (2 - ri);
          obj.position.add(new THREE.Vector3(x - center.x, 0.812 - box.min.y, -y - center.z));
          tokenClones.set(key, obj);
        }
        obj.userData.active = true;
        obj.visible = viewMode !== 'cast';
      }
    }
  };

  const discardCharacter = (group: THREE.Object3D | null) => {
    group?.traverse(node => {
      const animation = characterAnimations.get(node);
      if (!animation) return;
      animation.dispose();
      characterAnimations.delete(node);
    });
    discard(group);
  };

  async function loadActorGLB(path: string, signal: AbortSignal) {
    const canceled = () => new Error('Character loading canceled');
    const parse = downloadGLB(path, signal).then((bytes) => {
      if (signal.aborted) throw canceled();
      return loader.parseAsync(bytes, '/cast/');
    }).then((result) => {
      if (signal.aborted) {
        discard(result.scene);
        throw canceled();
      }
      return result;
    });
    let onAbort = () => {};
    const result = await Promise.race([parse, new Promise<never>((_, reject) => {
      onAbort = () => reject(canceled());
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    })]).finally(() => signal.removeEventListener('abort', onAbort));
    if (signal.aborted) {
      discard(result.scene);
      throw canceled();
    }
    return result;
  }

  async function loadCharacterModel(id: CastId, tier: 'desktop' | 'mobile', signal: AbortSignal): Promise<THREE.Group> {
    const entry = modelByTier.get(`${id}:${tier}`) ?? modelByTier.get(`${id}:desktop`);
    if (!entry) throw new Error(`Missing model for ${id}`);
    const gltf = await loadActorGLB(assetURL(entry.path), signal);
    if (signal.aborted) { discard(gltf.scene); throw new Error('Character loading canceled'); }
    const group = new THREE.Group();
    group.name = `character_${id}`;
    group.add(gltf.scene);
    group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = !lowPower;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
    });

    const animation = createCharacterAnimation(gltf.scene, gltf.animations);
    if (animation) characterAnimations.set(group, animation);

    // Seat-local mug prop for Arthur in both Desk and Cast modes
    if (id === 'arthur' && manifest.separateProp?.path) {
      try {
        const prop = await loadActorGLB(assetURL(manifest.separateProp.path), signal);
        if (signal.aborted) { discard(prop.scene); throw new Error('Character loading canceled'); }
        prop.scene.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = !lowPower;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
          }
        });
        group.add(prop.scene);
      } catch (err) {
        if (signal.aborted) { discardCharacter(group); throw err; }
        console.warn('Arthur mug prop failed to load', err);
      }
    }

    if (signal.aborted) { discardCharacter(group); throw new Error('Character loading canceled'); }
    return group;
  }

  const showCharacters = async (
    ids: CastId[],
    mode: 'desk' | 'cast' = 'desk',
    mood: CharacterMood = 'neutral',
  ) => {
    activeCharacterIds = ids;
    characterMood = mood;
    const prevMode = viewMode;
    viewMode = mode;
    refreshStill();
    if (!roomReady() || !scene || !camera || contextLost || preferredMode === 'static'
      || (phase === 'ready' && staticMode)) return;

    const tier: 'desktop' | 'mobile' = lowPower ? 'mobile' : 'desktop';
    const key = `${tier}:${ids.join(',')}`;

    if (mode === 'cast' && (prevMode !== 'cast' || key !== activeCharacterKey)) castYaw = 0;
    if (key === activeCharacterKey && !ids.length && prevMode === mode) return;
    if (key === activeCharacterKey && activeCharacter) {
      if (renderedMood !== mood) {
        applyExpression(activeCharacter, mood);
        renderedMood = mood;
        dirty = true;
      }
      if (prevMode !== mode) {
        applyVisibility();
        if (mode === 'cast') frameCast();
        else setCamera(activeAnchor, true);
      }
      return;
    }

    if (key === activeCharacterKey && pendingCharacterLoad) {
      if (prevMode !== mode) {
        applyVisibility();
        if (mode === 'desk') setCamera(activeAnchor, true);
        onProgress(mode === 'cast' ? 'Loading model…' : '');
      }
      return pendingCharacterLoad;
    }

    activeCharacterKey = key;
    const req = ++characterRequestId;
    const superseded = characterAbort;
    characterAbort = null;
    pendingCharacterLoad = null;
    wakeCharacterStartup?.();
    superseded?.abort();
    if (activeCharacter) {
      activeCharacter.parent?.remove(activeCharacter);
      discardCharacter(activeCharacter);
      activeCharacter = null;
      renderedMood = null;
      boundedCharacter = null;
    }
    applyVisibility();
    if (mode === 'desk' && prevMode === 'cast') setCamera(activeAnchor, true);
    if (!ids.length) {
      onProgress('');
      return;
    }

    onProgress(mode === 'cast' ? 'Loading model…' : '');
    const container = new THREE.Group();
    const controller = new AbortController();
    characterAbort = controller;
    const load = async () => {
      try {
        const settled = await Promise.allSettled(ids.map((id) => loadCharacterModel(id, tier, controller.signal)));
        const results = settled.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
        if (req !== characterRequestId || isDisposed()) {
          results.forEach(discardCharacter);
          return;
        }
        const failure = settled.find((result) => result.status === 'rejected');
        if (failure) {
          results.forEach(discardCharacter);
          throw failure.reason;
        }
        results.forEach((child, idx) => {
          if (results.length > 1) child.position.x = (idx - (results.length - 1) / 2) * 0.78;
          container.add(child);
        });
        activeCharacter = container;
        applyExpression(container, characterMood);
        renderedMood = characterMood;
        applyVisibility();
        if (viewMode === 'cast') frameCast();
        onProgress('');
      } catch (err) {
        if (activeCharacter === container) {
          container.parent?.remove(container);
          activeCharacter = null;
          renderedMood = null;
          boundedCharacter = null;
          cullingValid = false;
        }
        discardCharacter(container);
        if (req === characterRequestId && !isDisposed()) {
          activeCharacterKey = '';
          onProgress('');
          console.warn('Character model failed to load', err);
          if (viewMode === 'desk' && activeAnchor === 'witness') {
            preferredMode = 'static';
            enterStatic('Witness 3D model unavailable');
          }
        }
      } finally {
        if (req === characterRequestId && characterAbort === controller) {
          pendingCharacterLoad = null;
          characterAbort = null;
        }
      }
    };
    pendingCharacterLoad = load();
    return pendingCharacterLoad;
  };

  const setLayout = ({ collapsed = false, sheetHeight = 0 } = {}) => {
    if (panelCollapsed === collapsed && sheetOffsetPx === sheetHeight) return;
    panelCollapsed = collapsed;
    sheetOffsetPx = sheetHeight;
    if (roomReady()) {
      applyResponsiveProjection(baseCameraFov, false);
      dirty = true;
    }
  };

  const selectAnchor = (id: string, refresh: boolean) => {
    if (!isAnchorId(id)) return;
    const anchor = id;
    if (activeAnchor === anchor && viewMode === 'desk') return;
    activeAnchor = anchor;
    const switchingFromCast = viewMode === 'cast';
    if (switchingFromCast) {
      viewMode = 'desk';
      applyVisibility();
    }
    if (refresh) refreshStill();
    if (roomReady()) setCamera(anchor, switchingFromCast || REDUCED());
  };

  const select = (id: string) => selectAnchor(id, true);

  const updatePresentation = async ({ route, character, mood, board, introMotionPaused: pauseIntroMotion = false }: StagePresentation) => {
    if (introMotionPaused !== pauseIntroMotion) {
      introMotionPaused = pauseIntroMotion;
      if (introMotionPaused) {
        parallaxTarget.set(0, 0);
        parallaxCurrent.set(0, 0);
        if (roomReady() && camera && viewMode === 'desk') {
          camera.position.copy(baseCamPos);
          camera.quaternion.copy(baseCamQuat);
          dirty = true;
        }
      }
    }
    syncBoard(board);
    if (route !== 'cast') selectAnchor(route, false);
    await showCharacters(character ? [character] : [], route === 'cast' ? 'cast' : 'desk', mood);
  };

  const pick = (event: PointerEvent | MouseEvent): AnchorId | null => {
    if (!canvas || !camera || staticMode || !roomReady() || viewMode !== 'desk' || !roomGroup) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    for (const hit of raycaster.intersectObjects(roomGroup.children, true)) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        const id = parseAnchorName(obj.name);
        if (id) return id;
        obj = obj.parent;
      }
      if ((hit.object as THREE.Mesh).isMesh) break;
    }
    return null;
  };

  const onWindowPointerMove = (e: PointerEvent) => {
    if (introMotionPaused || REDUCED() || isMobileScreen() || staticMode || viewMode !== 'desk') return;
    parallaxTarget.set(
      (e.clientX / window.innerWidth - 0.5) * 2,
      (e.clientY / window.innerHeight - 0.5) * 2,
    );
  };

  const onCanvasPointerDown = (e: PointerEvent) => {
    if (!canvas || viewMode !== 'cast' || staticMode || !roomReady()) return;
    dragStartX = e.clientX;
    dragStartYaw = castYaw;
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
  };

  const onCanvasPointerMove = (e: PointerEvent) => {
    if (!canvas) return;
    if (viewMode === 'cast' && dragStartX !== null && activeCharacter) {
      castYaw = dragStartYaw + (e.clientX - dragStartX) * 0.01;
      activeCharacter.rotation.y = castYaw;
      dirty = true;
      return;
    }
    if (viewMode === 'cast') {
      canvas.style.cursor = 'grab';
      onHover(null, 0, 0);
      return;
    }
    const hitId = pick(e);
    canvas.style.cursor = hitId ? 'pointer' : '';
    const label = hitId ? ANCHOR_LABELS[hitId] : undefined;
    if (hitId && label) {
      onHover(label, e.clientX, e.clientY, hitId !== lastHoverId);
      lastHoverId = hitId;
    } else if (lastHoverId) {
      onHover(null, 0, 0);
      lastHoverId = null;
    }
  };

  const endDrag = () => {
    dragStartX = null;
    if (canvas) canvas.style.cursor = viewMode === 'cast' ? 'grab' : '';
  };

  const onCanvasPointerLeave = () => {
    if (canvas && dragStartX === null) canvas.style.cursor = '';
    onHover(null, 0, 0);
    lastHoverId = null;
  };

  const onCanvasClick = (e: MouseEvent) => {
    if (viewMode !== 'desk') return;
    const hit = pick(e);
    if (hit) onAnchor(hit);
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    enterStatic('WebGL context lost');
  };

  const onContextRestored = () => {
    contextLost = false;
    if (preferredMode === '3d' && phase === 'ready') resumeGraphics('3D restored');
  };

  window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
  canvas?.addEventListener('pointerdown', onCanvasPointerDown);
  canvas?.addEventListener('pointermove', onCanvasPointerMove);
  canvas?.addEventListener('pointerup', endDrag);
  canvas?.addEventListener('pointercancel', endDrag);
  canvas?.addEventListener('pointerleave', onCanvasPointerLeave);
  canvas?.addEventListener('click', onCanvasClick);
  canvas?.addEventListener('webglcontextlost', onContextLost);
  canvas?.addEventListener('webglcontextrestored', onContextRestored);

  const tick = (time: number) => {
    if (phase !== 'ready' || staticMode || !renderer || !scene || !camera) return;
    const dt = Math.min((time - lastTick) / 1000, 0.05);
    const rawDt = time - lastTick;
    lastTick = time;

    const reduced = REDUCED();
    const wasTransitioning = transition !== null;
    if (transition) {
      const t = reduced ? 1 : Math.min(1, (time - transition.start) / transition.duration);
      const s = t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
      baseCamPos.lerpVectors(transition.pos, transition.dest.position, s);
      baseCamPos.y += Math.sin(Math.PI * s) * transition.arcHeight;
      baseCamQuat.slerpQuaternions(transition.quat, transition.dest.quaternion, s);
      baseCameraFov = THREE.MathUtils.lerp(transition.fov, transition.dest.fov, s);
      applyResponsiveProjection(baseCameraFov, reduced);
      if (t >= 1) transition = null;
      dirty = true;
    }

    if (viewOffsetTransition) {
      const vt = reduced ? 1 : Math.min(1, (time - viewOffsetTransition.start) / viewOffsetTransition.duration);
      const vs = 1 - Math.pow(1 - vt, 3);
      viewOffsetCurrentX = THREE.MathUtils.lerp(viewOffsetTransition.fromX, viewOffsetTargetX, vs);
      viewOffsetCurrentY = THREE.MathUtils.lerp(viewOffsetTransition.fromY, viewOffsetTargetY, vs);
      if (vt >= 1) {
        viewOffsetCurrentX = viewOffsetTargetX;
        viewOffsetCurrentY = viewOffsetTargetY;
        viewOffsetTransition = null;
      }
      const w = stageEl.clientWidth || window.innerWidth;
      const h = stageEl.clientHeight || window.innerHeight;
      applyViewOffset(w, h, viewOffsetCurrentX, viewOffsetCurrentY);
      dirty = true;
    }

    if (!introMotionPaused && !reduced && !isMobileScreen() && viewMode === 'desk') {
      const prevX = parallaxCurrent.x;
      const prevY = parallaxCurrent.y;
      parallaxCurrent.lerp(parallaxTarget, 0.045);
      if (Math.abs(parallaxCurrent.x - prevX) > 0.0005 || Math.abs(parallaxCurrent.y - prevY) > 0.0005) {
        dirty = true;
      }
      parallaxRight.set(1, 0, 0).applyQuaternion(baseCamQuat);
      parallaxUp.set(0, 1, 0).applyQuaternion(baseCamQuat);
      const scale = activeAnchor === 'witness' ? 0.018 : 0.032;
      camera.position
        .copy(baseCamPos)
        .addScaledVector(parallaxRight, parallaxCurrent.x * scale)
        .addScaledVector(parallaxUp, -parallaxCurrent.y * scale * 0.55);
      camera.quaternion.copy(baseCamQuat);
    } else if (wasTransitioning) {
      camera.position.copy(baseCamPos);
      camera.quaternion.copy(baseCamQuat);
    }

    let animating = false;
    let offscreenCharacter: THREE.Group | null = null;
    if (dirty) cullingValid = false;
    if (activeCharacter) {
      // Only skip a character when it is outside the padded frustum and cannot cast visible shadows.
      const canCull = lowPower && !renderer.shadowMap.enabled && viewMode === 'desk'
        && !wasTransitioning && dragStartX === null
        && boundedCharacter === activeCharacter && !characterBounds.isEmpty();
      if (!canCull) {
        characterOnScreen = true;
        cullingValid = false;
      } else if (dirty || !cullingValid) {
        camera.updateMatrixWorld(true);
        cameraClipMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        characterFrustum.setFromProjectionMatrix(cameraClipMatrix);
        characterOnScreen = characterFrustum.intersectsBox(characterBounds);
        cullingValid = true;
      }
      if (canCull && !characterOnScreen) offscreenCharacter = activeCharacter;
      if (!introMotionPaused && !reduced && characterOnScreen) {
        for (const child of activeCharacter.children) {
          const animation = characterAnimations.get(child);
          if (animation?.animated) {
            animation.mixer.update(dt);
            animating = true;
          }
        }
      }
    }

    if (!dirty && !animating) return;
    const hidden = offscreenCharacter?.visible ? offscreenCharacter : null;
    if (hidden) hidden.visible = false;
    try {
      renderer.render(scene, camera);
    } finally {
      if (hidden) hidden.visible = true;
    }
    dirty = false;

    if (rawDt < 200 && rawDt > 70) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (lowPower && slowFrames > 140) enterStatic('Static view');
  };

  const releaseGraphics = () => {
    if (!isDisposed()) phase = 'idle';
    characterRequestId++;
    const superseded = characterAbort;
    characterAbort = null;
    pendingCharacterLoad = null;
    wakeCharacterStartup?.();
    superseded?.abort();
    if (roomAttempt) {
      const abandoned = roomAttempt;
      roomAttempt = null;
      window.clearTimeout(abandoned.timeout);
      abandoned.controller.abort();
    }
    stopAnimationLoop();
    anchorAbort?.abort();
    anchorAbort = null;
    activeCharacter?.parent?.remove(activeCharacter);
    discardCharacter(activeCharacter);
    discard(roomGroup);
    discard(castBackdrop);
    studioBgTex?.dispose();
    environmentTarget?.dispose();
    renderer?.dispose();
    renderer = null;
    scene = null;
    camera = null;
    environmentTarget = null;
    roomGroup = null;
    seatAnchor = null;
    castBackdrop = null;
    studioBgTex = null;
    activeCharacter = null;
    renderedMood = null;
    boundedCharacter = null;
    cullingValid = false;
    activeCharacterKey = '';
    roomLights = [];
    studioLights = [];
    transition = null;
    cams.clear();
    tokenTemplates.clear();
    tokenClones.clear();
    slowFrames = 0;
    renderWidth = 0;
    renderHeight = 0;
  };

  async function load(): Promise<void> {
    if (!canvas || renderer || phase !== 'idle') return;
    phase = 'loading';
    const attempt = { controller: new AbortController(), timeout: 0 };
    roomAttempt = attempt;
    const signal = attempt.controller.signal;
    const ownsAttempt = () => roomAttempt === attempt && !isDisposed();
    const currentAttempt = () => ownsAttempt() && !signal.aborted;
    onProgress('Loading room…');
    try {
      const context = canvas.getContext('webgl2', {
        antialias: !lowPower,
        alpha: false,
        powerPreference: lowPower ? 'low-power' : 'high-performance',
      });
      if (!context) throw new Error('WebGL 2 is unavailable');

      renderer = new THREE.WebGLRenderer({ canvas, context, antialias: !lowPower });
      renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.25 : 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      renderer.shadowMap.enabled = !lowPower;
      renderer.shadowMap.type = THREE.PCFShadowMap;

      scene = new THREE.Scene();
      studioBgTex = createStudioTexture();
      scene.background = roomBg;
      scene.fog = roomFog;

      let roomEnv: RoomEnvironment | null = null;
      let pmrem: THREE.PMREMGenerator | null = null;
      try {
        roomEnv = new RoomEnvironment();
        pmrem = new THREE.PMREMGenerator(renderer);
        environmentTarget = pmrem.fromScene(roomEnv, 0.04, 0.1, 100, { size: lowPower ? 64 : 128 });
        scene.environment = environmentTarget.texture;
        scene.environmentIntensity = 0.36;
      } catch {
        // optional IBL fallback
      } finally {
        roomEnv?.dispose();
        pmrem?.dispose();
      }

      baseCameraFov = 27.1;
      camera = new THREE.PerspectiveCamera(baseCameraFov, 1, 0.025, 80);
      baseCamPos.set(3.25, 2.8, 4.9);
      camera.position.copy(baseCamPos);
      camera.lookAt(0.32, 1.08, -0.5);
      baseCamQuat.copy(camera.quaternion);
      resize();

      castBackdrop = new THREE.Group();
      castBackdrop.visible = false;
      const shadowDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 1.75),
        new THREE.MeshBasicMaterial({
          map: createContactShadowTexture(),
          transparent: true,
          depthWrite: false,
        }),
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.002;
      castBackdrop.add(shadowDisc);
      scene.add(castBackdrop);

      const deskPath = `/assets/desk-${lowPower ? 'mobile' : 'desktop'}.glb`;
      const roomLoad = downloadGLB(deskPath, signal, (loaded, total) => {
        if (currentAttempt()) onProgress(`Loading room · ${Math.min(99, Math.round((loaded / total) * 100))}%`);
      }).then((bytes) => {
        if (!currentAttempt()) throw new Error('Room loading canceled');
        return loader.parseAsync(bytes, '/assets/');
      }).then((result) => {
        if (!currentAttempt()) {
          discard(result.scene);
          throw new Error('Room loading canceled');
        }
        return result;
      });
      let onAbort: () => void = () => {};
      const gltf = await Promise.race([
        roomLoad,
        new Promise<never>((_, reject) => {
          onAbort = () => reject(new Error('Room loading canceled'));
          if (signal.aborted) { onAbort(); return; }
          signal.addEventListener('abort', onAbort, { once: true });
          attempt.timeout = window.setTimeout(() => {
            reject(new Error('Room loading timed out'));
            attempt.controller.abort();
          }, 20000);
        }),
      ]).finally(() => {
        signal.removeEventListener('abort', onAbort);
        window.clearTimeout(attempt.timeout);
      });
      if (!currentAttempt()) {
        discard(gltf.scene);
        return;
      }

      roomGroup = gltf.scene;
      scene.add(roomGroup);
      roomGroup.updateMatrixWorld(true);
      seatAnchor = roomGroup.getObjectByName('witness_seat_anchor') ?? null;

      roomGroup.traverse((obj) => {
        if ((obj as THREE.Camera).isCamera) {
          obj.updateMatrixWorld(true);
          const id = obj.name.toLowerCase().replace(/^camera[_ .-]*/, '') as AnchorId;
          if (ANCHOR_NAMES.includes(id)) {
            const persp = obj as THREE.PerspectiveCamera;
            cams.set(id, {
              position: obj.getWorldPosition(new THREE.Vector3()),
              quaternion: obj.getWorldQuaternion(new THREE.Quaternion()),
              fov: persp.fov || 28,
            });
          }
        }
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = !lowPower;
          obj.receiveShadow = true;
        }
      });

      roomGroup.traverse((obj) => {
        const m = /^Token_(Arthur|Carton|Operator)$/i.exec(obj.name);
        if (m) tokenTemplates.set(m[1].toLowerCase(), obj);
      });
      boardMeta = (roomGroup.getObjectByName('anchor_board')?.userData as BoardMeta) ?? {};

      // Keep every desk view aligned front-facing across the desk (overrides angled GLB cameras).
      const anchorsController = new AbortController();
      anchorAbort = anchorsController;
      const anchorsTimeout = window.setTimeout(() => anchorsController.abort(), 5000);
      try {
        const response = await fetch('/assets/anchors.json', { signal: anchorsController.signal });
        if (response.ok) {
          const raw = (await response.json()) as AnchorsJson;
          if (!currentAttempt()) return;
          const values = (raw.anchors ?? raw) as Record<
            string,
            { position?: [number, number, number]; target?: [number, number, number]; fov?: number }
          >;
          for (const id of ANCHOR_NAMES) {
            const v = values[id];
            if (!v?.position || !v?.target) continue;
            const c = new THREE.PerspectiveCamera(v.fov ?? 30, 1, 0.025, 80);
            c.position.copy(blenderToThree(v.position));
            c.lookAt(blenderToThree(v.target));
            cams.set(id, { position: c.position.clone(), quaternion: c.quaternion.clone(), fov: c.fov });
          }
        }
      } catch {
        // anchors.json optional if GLB carries cameras
      } finally {
        window.clearTimeout(anchorsTimeout);
        if (anchorAbort === anchorsController) anchorAbort = null;
      }

      if (!currentAttempt()) return;
      if (!cams.has('establishing')) {
        cams.set('establishing', {
          position: camera.position.clone(),
          quaternion: camera.quaternion.clone(),
          fov: baseCameraFov,
        });
      }

      // Calibrated room lighting
      const keyTarget = new THREE.Object3D();
      keyTarget.position.set(0.55, 0.82, -0.35);
      const key = new THREE.DirectionalLight(0xffe8cd, 1.85);
      key.position.set(-3.6, 4.8, 1.9);
      key.target = keyTarget;
      key.castShadow = !lowPower;
      key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
      key.shadow.camera.left = -3.4;
      key.shadow.camera.right = 3.4;
      key.shadow.camera.top = 3.4;
      key.shadow.camera.bottom = -3.4;
      key.shadow.camera.near = 0.4;
      key.shadow.camera.far = 14;
      key.shadow.normalBias = 0.042;
      key.shadow.bias = -0.0008;
      key.shadow.radius = 4.5;

      const skyFill = new THREE.DirectionalLight(0xd4e2f0, 0.62);
      skyFill.position.set(3.8, 2.9, 2.8);

      const deskBounce = new THREE.PointLight(0xdcb992, 0.55, 2.8, 1.6);
      deskBounce.position.set(0.9, 0.92, -0.78);

      const faceTarget = new THREE.Object3D();
      faceTarget.position.set(0.9, 1.15, -1.35);
      const faceFill = new THREE.DirectionalLight(0xfff0dc, 0.48);
      faceFill.position.set(-0.2, 1.95, 2.1);
      faceFill.target = faceTarget;

      const practical = new THREE.PointLight(0xffcb80, 1.6, 3.2, 2);
      practical.position.set(2.25, 1.24, -0.63);

      const hemi = new THREE.HemisphereLight(0xe8ecf0, 0x7c634f, 0.85);
      scene.add(keyTarget, key, skyFill, deskBounce, faceTarget, faceFill, practical, hemi);
      roomLights = [key, skyFill, deskBounce, faceFill, practical, hemi];

      // Cast Studio 3-point portrait lighting
      const stKey = new THREE.DirectionalLight(0xfff0dd, 2.1);
      stKey.position.set(-2.2, 2.8, 3.2);
      const stFill = new THREE.DirectionalLight(0xc8d8eb, 0.95);
      stFill.position.set(2.8, 1.6, 2.2);
      const stRim = new THREE.DirectionalLight(0xffdfb4, 1.6);
      stRim.position.set(0.8, 2.6, -2.8);
      const stHemi = new THREE.HemisphereLight(0xeae6df, 0x3b3530, 0.72);
      scene.add(stKey, stFill, stRim, stHemi);
      studioLights = [stKey, stFill, stRim, stHemi];

      phase = 'room-ready';
      syncBoard(boardState, true);
      applyVisibility();
      if (viewMode === 'desk') setCamera(activeAnchor, true);

      if (activeCharacterIds.length) void showCharacters(activeCharacterIds, viewMode, characterMood);
      while (currentAttempt() && pendingCharacterLoad) {
        const pending = pendingCharacterLoad;
        let wake = () => {};
        const changed = new Promise<void>((resolve) => { wake = resolve; wakeCharacterStartup = wake; });
        try {
          await Promise.race([pending, changed]);
        } finally {
          if (wakeCharacterStartup === wake) wakeCharacterStartup = null;
        }
      }

      if (!currentAttempt() || !renderer || !scene || !camera) return;
      if (!contextLost) {
        renderer.compile(scene, camera);
        renderer.render(scene, camera);
      }
      phase = 'ready';
      onProgress('');
      if (preferredMode === '3d' && !contextLost) enterLive('3D ready');
    } catch (err) {
      if (!ownsAttempt()) return;
      releaseGraphics();
      onProgress('');
      const msg = err instanceof Error ? err.message : 'Unable to load 3D room';
      enterStatic(msg);
      console.warn('Desk renderer fallback:', err);
    } finally {
      if (roomAttempt === attempt) roomAttempt = null;
    }
  }

  const resumeGraphics = (reason = '3D ready') => {
    enterLive(reason);
    applyVisibility();
    if (viewMode === 'desk') setCamera(activeAnchor, true);
    else if (activeCharacter) frameCast();
    void showCharacters(activeCharacterIds, viewMode, characterMood);
  };

  const setRenderMode = (target: RenderMode) => {
    if (isDisposed()) return;
    preferredMode = target;
    if (target === 'static') {
      if (phase === 'loading' || phase === 'room-ready') {
        releaseGraphics();
        onProgress('');
      }
      enterStatic('Still view');
      return;
    }
    if (phase === 'ready' && scene && camera) {
      if (contextLost) return;
      resumeGraphics();
    } else if (phase === 'idle') {
      void load();
    }
  };

  const dispose = () => {
    phase = 'disposed';
    stillSwap.cancel();
    window.removeEventListener('pointermove', onWindowPointerMove);
    canvas?.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas?.removeEventListener('pointermove', onCanvasPointerMove);
    canvas?.removeEventListener('pointerup', endDrag);
    canvas?.removeEventListener('pointercancel', endDrag);
    canvas?.removeEventListener('pointerleave', onCanvasPointerLeave);
    canvas?.removeEventListener('click', onCanvasClick);
    canvas?.removeEventListener('webglcontextlost', onContextLost);
    canvas?.removeEventListener('webglcontextrestored', onContextRestored);
    releaseGraphics();
    resizeObserver?.disconnect();
    if (!resizeObserver) window.removeEventListener('resize', onViewportResize);
  };

  refreshStill(true);
  if (preferredMode === 'static') enterStatic('Still view');
  else void load();

  return { updatePresentation, select, showCharacters, setLayout, syncBoard, setRenderMode, dispose };
}

