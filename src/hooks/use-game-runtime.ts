import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import { CASE_SAVE_KEY, type CaseStorage, type SaveLocation } from '@/lib/case-journal';
import { checkMinicoHealth, defaultMinicoBaseUrl, runInterviewTurn } from '@/lib/minico-client';
import { createSound, type SoundEngine, type SoundName, type SoundScene } from '@/lib/sound';
import { playCueSafely } from '@/lib/game-audio-feedback';
import { makeStage, type StageController } from '@/lib/stage';
import { createGameOperations } from '@/state/game-operations';
import { selectActiveMood, selectSeatedWitness, type GameEvent, type GameMachineState } from '@/state/game-machine';
import type { CastManifest, NavRoute, RenderMode } from '@/types/game';

function syncStage(stage: StageController, state: GameMachineState) {
  const cast = state.route === 'cast';
  const hidden = state.route === 'establishing' && state.introStep !== null && state.introStep < 2;
  void stage.updatePresentation({
    route: state.route,
    character: cast ? state.selectedCast : hidden ? null : selectSeatedWitness(state),
    mood: cast ? 'neutral' : selectActiveMood(state),
    board: state.notebook?.board ?? {},
  });
}

function audioScene(state: GameMachineState): SoundScene {
  const decision = state.confirmModal?.kind === 'file' || state.confirmModal?.kind === 'accept' || state.confirmModal?.kind === 'decline';
  const listening = state.route === 'witness' && state.asyncStatus === 'interviewing' && state.lastInterview?.command.id === state.witness;
  return decision ? 'decision' : listening ? 'listening' : 'room';
}

function caseStorage(): CaseStorage | null {
  try { return window.localStorage; } catch { return null; }
}

function saveLocation(state: GameMachineState): SaveLocation {
  return {
    route: state.route,
    witness: state.witness,
    selectedCard: state.selectedCard,
    selectedCast: state.selectedCast,
    introStep: state.introStep,
  };
}

interface RuntimeProps {
  state: GameMachineState;
  stateRef: RefObject<GameMachineState>;
  dispatch: (event: GameEvent) => boolean;
  stageElRef: RefObject<HTMLElement | null>;
  workbenchRef: RefObject<HTMLElement | null>;
  navigate: (route: NavRoute, focusPanel?: boolean) => void;
  soundRef: RefObject<SoundEngine | null>;
}

export function useGameRuntime({ state, stateRef, dispatch, stageElRef, workbenchRef, navigate, soundRef }: RuntimeProps) {
  const stageRef = useRef<StageController | null>(null);
  const engineRef = useRef<BloodEngine | null>(null);
  const [manifestAttempt, setManifestAttempt] = useState(0);
  const stageLoading = useRef(false);
  const requestedRenderMode = useRef<RenderMode | null>(null);
  const lastLayout = useRef<{ stage: StageController; collapsed: boolean; sheetHeight: number } | null>(null);

  const play = useCallback((name: SoundName) => {
    const sound = soundRef.current;
    if (sound) playCueSafely(sound.play, name);
  }, [soundRef]);
  const operations = useMemo(() => createGameOperations({
    readState: () => stateRef.current,
    dispatch,
    getEngine: () => engineRef.current,
    interview: (engine, command, signal) => runInterviewTurn(engine, command, defaultMinicoBaseUrl(), signal),
    play,
  }), [stateRef, dispatch, play]);

  const notifyLayout = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const collapsed = stateRef.current.panelLayout === 'collapsed';
    const sheetHeight = collapsed ? 0 : workbenchRef.current?.getBoundingClientRect().height ?? 0;
    const old = lastLayout.current;
    if (old?.stage === stage && old.collapsed === collapsed && old.sheetHeight === sheetHeight) return;
    lastLayout.current = { stage, collapsed, sheetHeight };
    stage.setLayout({ collapsed, sheetHeight });
  }, [stateRef, workbenchRef]);

  useEffect(() => {
    const sound = createSound(() => audioScene(stateRef.current) === 'listening');
    soundRef.current = sound;
    dispatch({ type: 'SET_MUTED', muted: sound.isMuted() });
    return () => {
      sound.dispose();
      soundRef.current = null;
    };
  }, [dispatch, soundRef, stateRef]);

  useEffect(() => {
    soundRef.current?.setScene(audioScene(state));
  }, [soundRef, state.route, state.witness, state.asyncStatus, state.lastInterview?.command.id, state.confirmModal?.kind]);

  useEffect(() => {
    const abort = new AbortController();
    void createBloodEngine({
      signal: abort.signal,
      persistence: {
        storage: caseStorage(),
        readLocation: () => saveLocation(stateRef.current),
        onStatus: status => { if (!abort.signal.aborted) dispatch({ type: 'SET_SAVE_STATUS', status }); },
      },
    }).then(engine => {
      if (abort.signal.aborted) return;
      engineRef.current = engine;
      const resumed = engine.getResumeInfo();
      const notebook = engine.getNotebook(resumed.location?.witness ?? stateRef.current.witness, resumed.filedReport);
      dispatch({
        type: 'ENGINE_READY',
        notebook,
        restored: resumed.restored,
        hadProgress: resumed.hadProgress,
        location: resumed.location,
        saveStatus: resumed.status,
      });
    }).catch(error => {
      if (abort.signal.aborted) return;
      dispatch({ type: 'ENGINE_FAILED', error: error instanceof Error ? error.message : String(error) });
    });
    return () => {
      abort.abort();
      operations.reset();
      engineRef.current = null;
    };
  }, [dispatch, operations, stateRef]);

  useEffect(() => {
    if (state.engineLifecycle !== 'ready') return;
    const timer = window.setTimeout(() => engineRef.current?.saveLocation(saveLocation(stateRef.current)), 160);
    return () => window.clearTimeout(timer);
  }, [state.engineLifecycle, state.route, state.witness, state.selectedCard, state.selectedCast, state.introStep, stateRef]);

  useEffect(() => {
    const check = (event: StorageEvent) => {
      if (event.key === CASE_SAVE_KEY || event.key === null) engineRef.current?.checkSaveConflict();
    };
    window.addEventListener('storage', check);
    return () => window.removeEventListener('storage', check);
  }, []);

  const clearSavedCase = useCallback(() => engineRef.current?.clearSavedCase() ?? false, []);

  useEffect(() => {
    const abort = new AbortController();
    let polling = false;
    const read = () => stateRef.current;
    const poll = async () => {
      if (polling || abort.signal.aborted || read().asyncStatus === 'interviewing') return;
      polling = true;
      const revision = read().modelHealthRevision;
      let ok = false;
      try {
        ok = await checkMinicoHealth(defaultMinicoBaseUrl(), abort.signal);
      } catch {
        // Health is advisory: a failed probe never prevents documentary play.
      } finally {
        polling = false;
      }
      if (abort.signal.aborted || read().modelHealthRevision !== revision || read().asyncStatus === 'interviewing') return;
      dispatch({ type: 'SET_MODEL_HEALTH', health: ok ? 'online' : 'offline', message: ok ? 'Minico ready' : 'Minico offline' });
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 25000);
    return () => { abort.abort(); window.clearInterval(timer); };
  }, [dispatch, stateRef]);

  useEffect(() => {
    const abort = new AbortController();
    stageLoading.current = true;
    void (async () => {
      try {
        const response = await fetch('/cast/manifest.json', { signal: abort.signal });
        if (!response.ok) throw new Error(`Manifest HTTP ${response.status}`);
        const manifest = await response.json() as CastManifest;
        if (abort.signal.aborted || !stageElRef.current) return;
        const stage = makeStage(stageElRef.current, manifest, {
          onAnchor: id => navigate(id, true),
          onHover: (label, x, y, changed) => {
            dispatch({ type: 'SET_HOVER', tooltip: label ? { label, x, y } : null });
            if (label && changed) play('hover');
          },
          onProgress: message => dispatch({ type: 'SET_PROGRESS', message }),
          onMode: (mode, reason) => dispatch({ type: 'SET_RENDER_MODE', mode, reason }),
        });
        stageRef.current = stage;
        syncStage(stage, stateRef.current);
        notifyLayout();
        if (requestedRenderMode.current !== null) stage.setRenderMode(requestedRenderMode.current);
      } catch (error) {
        if (!abort.signal.aborted) {
          console.warn('Stage init failed:', error);
          dispatch({ type: 'SET_RENDER_MODE', mode: 'static', reason: '3D room unavailable' });
          dispatch({ type: 'SET_PROGRESS', message: '3D room unavailable. Choose 3D to retry.' });
        }
      } finally {
        if (!abort.signal.aborted) stageLoading.current = false;
      }
    })();
    return () => {
      abort.abort();
      stageLoading.current = false;
      stageRef.current?.dispose();
      stageRef.current = null;
      lastLayout.current = null;
    };
  }, [dispatch, navigate, notifyLayout, play, stageElRef, stateRef, manifestAttempt]);

  useEffect(() => {
    if (stageRef.current) syncStage(stageRef.current, state);
  }, [state.route, state.introStep, state.selectedCast, state.witness, state.stance, state.notebook]);

  useEffect(() => {
    const workbench = workbenchRef.current;
    if (!workbench) return;
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', notifyLayout);
      workbench.addEventListener('transitionend', notifyLayout);
      return () => {
        window.removeEventListener('resize', notifyLayout);
        workbench.removeEventListener('transitionend', notifyLayout);
      };
    }
    const observer = new ResizeObserver(notifyLayout);
    observer.observe(workbench);
    return () => observer.disconnect();
  }, [notifyLayout, workbenchRef]);

  useEffect(notifyLayout, [notifyLayout, state.panelLayout, state.route]);

  const setRenderMode = (mode: RenderMode) => {
    requestedRenderMode.current = mode;
    if (stageRef.current) stageRef.current.setRenderMode(mode);
    else if (mode === '3d' && !stageLoading.current) setManifestAttempt(attempt => attempt + 1);
  };

  return { operations, setRenderMode, clearSavedCase };
}
