import { createBrowserMinico, type ModelStatus } from '@/lib/browser-minico/client';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import { CASE_SAVE_KEY, type CaseStorage, type SaveLocation } from '@/lib/case-journal';
import { checkMinicoHealth, defaultMinicoBaseUrl, runInterviewTurn } from '@/lib/minico-client';
import { startModelHealthMonitor } from '@/lib/model-health-monitor';
import { createSound, type SoundEngine, type SoundName, type SoundScene } from '@/lib/sound';
import { playCueSafely } from '@/lib/game-audio-feedback';
import type { StagePresentation } from '@/lib/stage';
import { createStageHost, preferredStageMode, type StageHost } from '@/lib/stage-host';
import { createGameOperations } from '@/state/game-operations';
import { selectActiveMood, selectSeatedWitness, type GameEvent, type GameMachineState } from '@/state/game-machine';
import type { NavRoute, RenderMode } from '@/types/game';

export function presentationFor(state: GameMachineState): StagePresentation {
  const cast = state.route === 'cast';
  const introMotionPaused = state.route === 'establishing' && state.introStep !== null;
  const hidden = introMotionPaused && state.introStep !== null && state.introStep < 2;
  return {
    route: state.route,
    introMotionPaused,
    character: cast ? state.selectedCast : hidden ? null : selectSeatedWitness(state),
    mood: cast ? 'neutral' : selectActiveMood(state),
    board: state.notebook?.hasReconstruction && (state.boardView === 'account' || state.notebook.filed && !Object.keys(state.notebook.investigatorSketch ?? {}).length)
      ? state.notebook.board : state.notebook?.investigatorSketch ?? {},
  };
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
  const [modelStatus, setModelStatus] = useState<ModelStatus>({ phase: 'idle' });
  // Never forward an on-device interview to a server after a failed load.
  const [local] = useState(() => {
    const mode = new URLSearchParams(location.search).get('minico');
    const useServer = mode === 'server' || (mode !== 'browser' && import.meta.env.VITE_MINICO_BASE_URL?.trim());
    return useServer ? null : createBrowserMinico(setModelStatus);
  });
  useEffect(() => () => local?.stop(), [local]);
  const stageRef = useRef<StageHost | null>(null);
  const engineRef = useRef<BloodEngine | null>(null);
  const requestedRenderMode = useRef<RenderMode | null>(null);
  const lastLayout = useRef<{ stage: StageHost; collapsed: boolean; sheetHeight: number } | null>(null);

  const play = useCallback((name: SoundName) => {
    const sound = soundRef.current;
    if (sound) playCueSafely(sound.play, name);
  }, [soundRef]);
  const operations = useMemo(() => createGameOperations({
    readState: () => stateRef.current,
    dispatch,
    getEngine: () => engineRef.current,
    interview: (engine, command, signal) => runInterviewTurn(engine, command, defaultMinicoBaseUrl(), signal, local?.complete),
    play,
  }), [stateRef, dispatch, play, local]);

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
  const retrySave = useCallback(() => engineRef.current?.retrySave() ?? false, []);

  useEffect(() => local ? undefined : startModelHealthMonitor(
    () => stateRef.current,
    signal => checkMinicoHealth(defaultMinicoBaseUrl(), signal),
    ok => dispatch({ type: 'SET_MODEL_HEALTH', health: ok ? 'online' : 'offline', message: ok ? 'Minico ready' : 'Minico offline' }),
  ), [dispatch, stateRef, local]);

  useEffect(() => {
    const element = stageElRef.current;
    if (!element) return;
    const host = createStageHost(element, {
      onAnchor: id => navigate(id, true),
      onHover: (label, x, y, changed) => {
        dispatch({ type: 'SET_HOVER', tooltip: label ? { label, x, y } : null });
        if (label && changed) play('hover');
      },
      onProgress: message => dispatch({ type: 'SET_PROGRESS', message }),
      onMode: (mode, reason) => dispatch({ type: 'SET_RENDER_MODE', mode, reason }),
    }, {
      initialMode: requestedRenderMode.current ?? preferredStageMode(location.search),
      initialPresentation: presentationFor(stateRef.current),
    });
    stageRef.current = host;
    notifyLayout();
    return () => {
      host.dispose();
      stageRef.current = null;
      lastLayout.current = null;
    };
  }, [dispatch, navigate, notifyLayout, play, stageElRef, stateRef]);

  useEffect(() => {
    void stageRef.current?.updatePresentation(presentationFor(state));
  }, [state.route, state.introStep, state.selectedCast, state.witness, state.stance, state.boardView, state.notebook]);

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
    stageRef.current?.setRenderMode(mode);
  };

  return { operations, setRenderMode, clearSavedCase, retrySave, local, modelStatus };
}
