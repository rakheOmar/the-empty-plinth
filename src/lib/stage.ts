import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AnchorId,
  BoardPlacements,
  CastId,
  CastManifest,
  CharacterMood,
  RenderMode,
} from '@/types/game';
import { SLOT_COLS, SLOT_ROWS } from '@/lib/constants';

export const ANCHORS: Record<AnchorId, string> = {
  establishing: 'Desk',
  leads: 'Leads',
  evidence: 'Evidence',
  board: 'Board',
  witness: 'Interview',
  compare: 'Compare',
  timeline: 'Timeline',
  report: 'Report',
};

const ANCHOR_LABELS: Partial<Record<AnchorId, string>> = {
  leads: 'File tray · Leads',
  evidence: 'Evidence tray',
  board: 'Reconstruction board',
  witness: 'Witness chair · Interview',
  compare: 'Binder · Compare',
  timeline: 'Log device · Timeline',
  report: 'Clipboard · Report',
};

const ANCHOR_NAMES = Object.keys(ANCHORS) as AnchorId[];
const ANCHOR_ALIASES: Record<string, AnchorId> = {
  plunger: 'timeline',
  witness_chair: 'witness',
};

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

export interface StageCallbacks {
  onAnchor?: (id: AnchorId) => void;
  onProgress?: (message: string) => void;
  onMode?: (mode: RenderMode, reason: string) => void;
  onHover?: (label: string | null, x: number, y: number, changed?: boolean) => void;
}

export interface StageController {
  select(id: string): void;
  showCharacters(ids: CastId[], mode?: 'desk' | 'cast', mood?: CharacterMood): Promise<void>;
  setMood(mood: CharacterMood): void;
  setLayout(layout: { collapsed?: boolean; sheetHeight?: number }): void;
  syncBoard(board: BoardPlacements): void;
  setRenderMode(target: RenderMode): void;
  toggle(): void;
  dispose(): void;
}

function assetURL(path: string): string {
  return '/cast/' + path.replace(/^runtime\//, '');
}

function parseAnchorName(name = ''): AnchorId | null {
  const n = name.toLowerCase();
  for (const id of ['witness_chair', 'plunger', ...ANCHOR_NAMES]) {
    if (n === 'anchor_' + id || n.startsWith('anchor_' + id + '.') || n.startsWith('anchor_' + id + '_')) {
      return ANCHOR_ALIASES[id] ?? (id as AnchorId);
    }
  }
  return null;
}

function discard(group: THREE.Object3D | null): void {
  if (!group) return;
  group.traverse((node) => {
    const mesh = node as THREE.Mesh & { skeleton?: THREE.Skeleton };
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if ((value as THREE.Texture | null)?.isTexture) (value as THREE.Texture).dispose();
      }
      material.dispose();
    }
    mesh.skeleton?.dispose();
  });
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
  let imageIndex = 0;

  let activeAnchor: AnchorId = 'establishing';
  let viewMode: 'desk' | 'cast' = 'desk';
  let staticMode = true;
  let ready = false;
  let loading = false;
  let disposed = false;
  let forcedStatic = new URLSearchParams(location.search).get('render') === 'static';
  let panelCollapsed = false;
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
  let activeCharacterIds: CastId[] = [];
  let activeCharacterKey = '';
  let characterMood: CharacterMood = 'neutral';
  let characterRequestId = 0;
  let transition: {
    start: number;
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
    fov: number;
    dest: CameraPose;
  } | null = null;
  let dirty = true;
  let boardState: BoardPlacements = {};
  let boardMeta: BoardMeta = {};
  let castYaw = 0.25;
  let dragStartX: number | null = null;
  let dragStartYaw = 0;
  let slowFrames = 0;
  let lastTick = performance.now();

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

  const showImage = (id: AnchorId, instant = false) => {
    if (images.length < 2) return;
    const fallbackId: AnchorId = ANCHOR_NAMES.includes(id) ? id : 'establishing';
    const oldImg = images[imageIndex];
    const nextIndex = 1 - imageIndex;
    const nextImg = images[nextIndex];
    const path = `/fallback/${fallbackId}.webp`;
    if (oldImg.getAttribute('src') === path && oldImg.classList.contains('visible')) return;
    const activate = () => {
      const currentFallback: AnchorId = ANCHOR_NAMES.includes(activeAnchor)
        ? activeAnchor
        : 'establishing';
      if (currentFallback !== fallbackId) return;
      nextImg.classList.toggle('instant', instant || REDUCED());
      nextImg.classList.add('visible');
      oldImg.classList.remove('visible');
      imageIndex = nextIndex;
    };
    nextImg.onload = activate;
    nextImg.onerror = () => {
      if (fallbackId !== 'establishing') {
        nextImg.onerror = null;
        nextImg.src = '/fallback/establishing.webp';
      }
    };
    nextImg.src = path;
    if (nextImg.complete && nextImg.naturalWidth) activate();
  };

  const enterStatic = (reason: string) => {
    staticMode = true;
    stageEl.classList.remove('webgl-active');
    stageEl.classList.add('static-active');
    onHover(null, 0, 0);
    onMode('static', reason);
    showImage(activeAnchor, true);
  };

  const enterLive = (reason = '3D ready') => {
    staticMode = false;
    stageEl.classList.add('webgl-active');
    stageEl.classList.remove('static-active');
    onMode('3d', reason);
    dirty = true;
  };

  const applyResponsiveProjection = (baseFov: number) => {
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

    if (isMobileScreen() && !panelCollapsed && sheetOffsetPx > 60 && viewMode === 'desk') {
      const shiftY = Math.min(h * 0.22, sheetOffsetPx * 0.48);
      camera.setViewOffset(w, h, 0, shiftY, w, h);
    } else if (
      !isMobileScreen() &&
      !panelCollapsed &&
      viewMode === 'desk' &&
      (activeAnchor === 'establishing' || activeAnchor === 'witness')
    ) {
      camera.setViewOffset(w, h, -Math.round(w * 0.12), 0, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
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
      applyResponsiveProjection(aspect < 0.9 ? 34 : 29);
      transition = null;
      dirty = true;
    }
  };

  const resize = () => {
    if (!renderer || !camera) return;
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    if (viewMode === 'cast') {
      frameCast();
    } else {
      const dest = cams.get(activeAnchor) ?? cams.get('establishing');
      applyResponsiveProjection(dest?.fov ?? camera.fov);
    }
    dirty = true;
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stageEl);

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
      applyResponsiveProjection(dest.fov);
      transition = null;
    } else {
      transition = {
        start: performance.now(),
        pos: baseCamPos.clone(),
        quat: baseCamQuat.clone(),
        fov: camera.fov,
        dest,
      };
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
      activeCharacter.updateMatrixWorld(true);
    }
    dirty = true;
  };

  const syncBoard = (board: BoardPlacements = {}) => {
    boardState = board ?? {};
    dirty = true;
    if (!ready || !scene) return;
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

  async function loadCharacterModel(id: CastId, tier: 'desktop' | 'mobile'): Promise<THREE.Group> {
    const entry = modelByTier.get(`${id}:${tier}`) ?? modelByTier.get(`${id}:desktop`);
    if (!entry) throw new Error(`Missing model for ${id}`);
    const gltf = await loader.loadAsync(assetURL(entry.path));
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

    const mixer = new THREE.AnimationMixer(gltf.scene);
    group.userData.mixer = mixer;
    if (gltf.animations[0]) mixer.clipAction(gltf.animations[0]).play();
    const blink = THREE.AnimationClip.findByName(gltf.animations, 'Sato_Blink');
    if (blink) mixer.clipAction(blink).play();

    // Seat-local mug prop for Arthur in both Desk and Cast modes
    if (id === 'arthur' && manifest.separateProp?.path) {
      try {
        const prop = await loader.loadAsync(assetURL(manifest.separateProp.path));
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
        console.warn('Arthur mug prop failed to load', err);
      }
    }

    applyExpression(gltf.scene, characterMood);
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
    if (!ready || !scene || !camera) return;

    const tier: 'desktop' | 'mobile' = lowPower ? 'mobile' : 'desktop';
    const key = `${mode}:${tier}:${ids.join(',')}`;

    if (key === activeCharacterKey && activeCharacter) {
      applyExpression(activeCharacter, mood);
      applyVisibility();
      if (mode === 'cast') frameCast();
      else if (prevMode === 'cast') setCamera(activeAnchor, true);
      if (!staticMode) renderer?.render(scene, camera);
      return;
    }

    activeCharacterKey = key;
    const req = ++characterRequestId;
    if (activeCharacter) {
      activeCharacter.parent?.remove(activeCharacter);
      discard(activeCharacter);
      activeCharacter = null;
    }
    applyVisibility();
    if (mode === 'desk' && prevMode === 'cast') setCamera(activeAnchor, true);
    if (!ids.length) return;

    onProgress(mode === 'cast' ? 'Loading model…' : '');
    const container = new THREE.Group();
    try {
      const results = await Promise.all(ids.map((id) => loadCharacterModel(id, tier)));
      if (req !== characterRequestId || disposed) {
        results.forEach(discard);
        return;
      }
      results.forEach((child, idx) => {
        if (results.length > 1) child.position.x = (idx - (results.length - 1) / 2) * 0.78;
        container.add(child);
      });
      activeCharacter = container;
      if (mode === 'cast') castYaw = 0;
      applyVisibility();
      if (mode === 'cast') frameCast();
      else if (prevMode === 'cast') setCamera(activeAnchor, true);
      if (!staticMode) renderer?.render(scene, camera);
      onProgress('');
    } catch (err) {
      discard(container);
      if (req === characterRequestId) {
        activeCharacterKey = '';
        onProgress('');
        console.warn('Character model failed to load', err);
      }
    }
  };

  const setMood = (mood: CharacterMood) => {
    characterMood = mood;
    if (activeCharacter && viewMode === 'desk') {
      applyExpression(activeCharacter, mood);
      dirty = true;
    }
  };

  const setLayout = ({ collapsed = false, sheetHeight = 0 } = {}) => {
    panelCollapsed = collapsed;
    sheetOffsetPx = sheetHeight;
    if (ready) resize();
  };

  const select = (id: string) => {
    if (!ANCHOR_NAMES.includes(id as AnchorId)) return;
    const anchor = id as AnchorId;
    activeAnchor = anchor;
    const switchingFromCast = viewMode === 'cast';
    if (switchingFromCast) {
      viewMode = 'desk';
      applyVisibility();
    }
    showImage(anchor);
    if (ready) setCamera(anchor, switchingFromCast || REDUCED());
  };

  const pick = (event: PointerEvent | MouseEvent): AnchorId | null => {
    if (!canvas || !camera || staticMode || !ready || viewMode !== 'desk' || !roomGroup) return null;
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
    if (REDUCED() || isMobileScreen() || staticMode || viewMode !== 'desk') return;
    parallaxTarget.set(
      (e.clientX / window.innerWidth - 0.5) * 2,
      (e.clientY / window.innerHeight - 0.5) * 2,
    );
  };

  const onCanvasPointerDown = (e: PointerEvent) => {
    if (!canvas || viewMode !== 'cast' || staticMode || !ready) return;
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
    enterStatic('WebGL context lost');
  };

  const onContextRestored = () => {
    if (!forcedStatic && ready) enterLive('3D restored');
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
    if (disposed || staticMode || !ready || !renderer || !scene || !camera) return;
    const dt = Math.min((time - lastTick) / 1000, 0.05);
    const rawDt = time - lastTick;
    lastTick = time;

    let animating = false;
    if (!REDUCED() && activeCharacter) {
      for (const child of activeCharacter.children) {
        const mixer = child.userData.mixer as THREE.AnimationMixer | undefined;
        if (mixer) {
          mixer.update(dt);
          animating = true;
        }
      }
    }

    if (transition) {
      const t = Math.min(1, (time - transition.start) / 480);
      const s = t * t * (3 - 2 * t);
      baseCamPos.lerpVectors(transition.pos, transition.dest.position, s);
      baseCamQuat.slerpQuaternions(transition.quat, transition.dest.quaternion, s);
      applyResponsiveProjection(THREE.MathUtils.lerp(transition.fov, transition.dest.fov, s));
      if (t >= 1) transition = null;
      dirty = true;
    }

    if (!REDUCED() && !isMobileScreen() && viewMode === 'desk') {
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
    } else if (transition) {
      camera.position.copy(baseCamPos);
      camera.quaternion.copy(baseCamQuat);
    }

    if (!dirty && !animating) return;
    renderer.render(scene, camera);
    dirty = false;

    if (rawDt < 200 && rawDt > 70) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (lowPower && slowFrames > 140) enterStatic('Static view');
  };

  async function load(): Promise<void> {
    if (!canvas || renderer || loading || disposed) return;
    loading = true;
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

      try {
        const roomEnv = new RoomEnvironment();
        const pmrem = new THREE.PMREMGenerator(renderer);
        environmentTarget = pmrem.fromScene(roomEnv, 0.04, 0.1, 100, { size: lowPower ? 64 : 128 });
        scene.environment = environmentTarget.texture;
        scene.environmentIntensity = 0.36;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        // optional IBL fallback
      }

      camera = new THREE.PerspectiveCamera(27.1, 1, 0.025, 80);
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
      const gltf = await Promise.race([
        loader.loadAsync(deskPath, (event) => {
          if (event.total) {
            onProgress(`Loading room · ${Math.min(99, Math.round((event.loaded / event.total) * 100))}%`);
          }
        }),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('Room loading timed out')), 20000),
        ),
      ]);
      if (disposed) return;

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
      try {
        const response = await fetch('/assets/anchors.json');
        if (response.ok) {
          const raw = (await response.json()) as AnchorsJson;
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
      }

      if (!cams.has('establishing')) {
        cams.set('establishing', {
          position: camera.position.clone(),
          quaternion: camera.quaternion.clone(),
          fov: camera.fov,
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

      ready = true;
      syncBoard(boardState);
      applyVisibility();
      if (viewMode === 'desk') setCamera(activeAnchor, true);

      if (activeCharacterIds.length) {
        await showCharacters(activeCharacterIds, viewMode, characterMood);
      }

      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      loading = false;
      onProgress('');
      if (!forcedStatic) enterLive('3D ready');
      lastTick = performance.now();
      renderer.setAnimationLoop(tick);
    } catch (err) {
      loading = false;
      onProgress('');
      const msg = err instanceof Error ? err.message : 'Unable to load 3D room';
      enterStatic(msg);
      console.warn('Desk renderer fallback:', err);
    }
  }

  const setRenderMode = (target: RenderMode) => {
    if (target === 'static') {
      forcedStatic = true;
      enterStatic('Still view');
      return;
    }
    forcedStatic = false;
    if (ready && scene && camera) {
      enterLive('3D ready');
      applyVisibility();
      if (viewMode === 'desk') setCamera(activeAnchor, true);
      if (activeCharacterIds.length && !activeCharacter) {
        void showCharacters(activeCharacterIds, viewMode, characterMood);
      }
      renderer?.render(scene, camera);
    } else {
      void load();
    }
  };

  const toggle = () => setRenderMode(staticMode ? '3d' : 'static');

  const dispose = () => {
    disposed = true;
    renderer?.setAnimationLoop(null);
    window.removeEventListener('pointermove', onWindowPointerMove);
    canvas?.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas?.removeEventListener('pointermove', onCanvasPointerMove);
    canvas?.removeEventListener('pointerup', endDrag);
    canvas?.removeEventListener('pointercancel', endDrag);
    canvas?.removeEventListener('pointerleave', onCanvasPointerLeave);
    canvas?.removeEventListener('click', onCanvasClick);
    canvas?.removeEventListener('webglcontextlost', onContextLost);
    canvas?.removeEventListener('webglcontextrestored', onContextRestored);
    discard(activeCharacter);
    discard(roomGroup);
    studioBgTex?.dispose();
    environmentTarget?.dispose();
    renderer?.dispose();
    resizeObserver.disconnect();
  };

  showImage('establishing', true);
  if (forcedStatic) enterStatic('Still view');
  else void load();

  return { select, showCharacters, setMood, setLayout, syncBoard, setRenderMode, toggle, dispose };
}
