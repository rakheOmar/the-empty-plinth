import { useCallback, useEffect, useReducer, useRef } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import type {
  CastId,
  CastManifest,
  InterviewCommand,
  NavRoute,
  Report,
  SlotId,
  WitnessId,
} from '@/types/game';
import { createBloodEngine, type BloodEngine } from '@/lib/blood-engine';
import {
  checkMinicoHealth,
  defaultMinicoBaseUrl,
  isMinicoConnectivityError,
  runInterviewTurn,
} from '@/lib/minico-client';
import { createSound, type SoundEngine, type SoundName } from '@/lib/sound';
import { makeStage, type StageController } from '@/lib/stage';
import { NAV_ROUTES, WITNESS_NAME } from '@/lib/constants';
import {
  canFileReport,
  canRetryInterview,
  canSendInterview,
  canStartAsync,
  createInitialState,
  gameReducer,
  selectActiveMood,
  selectDraftPlacements,
  selectModelDisplay,
  selectSeatedWitness,
} from '@/state/game-machine';
import { CanvasHud } from '@/components/CanvasHud';
import { DeskTooltip } from '@/components/DeskTooltip';
import { Workbench } from '@/components/Workbench';
import { DeskView } from '@/components/DeskView';
import { LeadsView } from '@/components/LeadsView';
import { EvidenceView } from '@/components/EvidenceView';
import { BoardView } from '@/components/BoardView';
import { InterviewComposer, InterviewView } from '@/components/InterviewView';
import { CompareView } from '@/components/CompareView';
import { TimelineView } from '@/components/TimelineView';
import { ReportView } from '@/components/ReportView';
import { CastView } from '@/components/CastView';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export default function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => {
    let muted = false;
    try {
      muted = localStorage.getItem('empty-plinth-muted') === '1';
    } catch {
      muted = false;
    }
    const forcedStatic =
      typeof location !== 'undefined' &&
      new URLSearchParams(location.search).get('render') === 'static';
    return createInitialState(muted, forcedStatic ? 'static' : 'static');
  });

  const stageElRef = useRef<HTMLElement | null>(null);
  const workbenchRef = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const stageRef = useRef<StageController | null>(null);
  const engineRef = useRef<BloodEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const lastReportRef = useRef<Report | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const playSound = useCallback((name: SoundName) => {
    void soundRef.current?.play(name);
  }, []);

  const notifyLayout = useCallback(() => {
    const wb = workbenchRef.current;
    const collapsed = stateRef.current.panelLayout === 'collapsed';
    const sheetHeight = !collapsed && wb ? wb.getBoundingClientRect().height : 0;
    stageRef.current?.setLayout({ collapsed, sheetHeight });
  }, []);

  const navigate = useCallback(
    (route: NavRoute, focusPanel = false) => {
      if (route !== stateRef.current.route) playSound('tab');
      dispatch({ type: 'NAVIGATE', route, resetScroll: focusPanel });
      if (focusPanel) {
        window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0);
      }
    },
    [playSound],
  );

  // Boot sound, Blood WASM engine, Three.js stage, and Minico health check
  useEffect(() => {
    const sound = createSound();
    soundRef.current = sound;
    dispatch({ type: 'SET_MUTED', muted: sound.isMuted() });

    let cancelled = false;
    const minicoBaseUrl = defaultMinicoBaseUrl();

    const pollHealth = async () => {
      const ok = await checkMinicoHealth(minicoBaseUrl);
      if (cancelled) return;
      dispatch({
        type: 'SET_MODEL_HEALTH',
        health: ok ? 'online' : 'offline',
        message: ok ? 'Minico ready' : 'Minico offline',
      });
    };

    void pollHealth();
    const healthTimer = window.setInterval(() => void pollHealth(), 25000);

    (async () => {
      try {
        const res = await fetch('/cast/manifest.json');
        if (!res.ok) throw new Error(`Manifest HTTP ${res.status}`);
        const manifest = (await res.json()) as CastManifest;
        if (cancelled || !stageElRef.current) return;
        const stage = makeStage(stageElRef.current, manifest, {
          onAnchor: (id) => navigate(id, true),
          onHover: (label, x, y, changed) => {
            if (!label) {
              dispatch({ type: 'SET_HOVER', tooltip: null });
              return;
            }
            dispatch({ type: 'SET_HOVER', tooltip: { label, x, y } });
            if (changed) void soundRef.current?.play('hover');
          },
          onProgress: (message) => dispatch({ type: 'SET_PROGRESS', message }),
          onMode: (mode, reason) => dispatch({ type: 'SET_RENDER_MODE', mode, reason }),
        });
        stageRef.current = stage;
        void stage.showCharacters([], 'desk', 'neutral');
        notifyLayout();
      } catch (err) {
        console.warn('Stage init failed:', err);
      }
    })();

    (async () => {
      try {
        const engine = await createBloodEngine();
        if (cancelled) return;
        engineRef.current = engine;
        dispatch({
          type: 'ENGINE_READY',
          notebook: engine.getNotebook(stateRef.current.witness, lastReportRef.current),
        });
      } catch (err) {
        if (cancelled) return;
        dispatch({
          type: 'ENGINE_FAILED',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();

    const onResize = () => notifyLayout();
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      window.clearInterval(healthTimer);
      window.removeEventListener('resize', onResize);
      stageRef.current?.dispose();
      stageRef.current = null;
      sound.dispose();
      soundRef.current = null;
    };
  }, [navigate, notifyLayout]);

  // Synchronize 3D stage with state changes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.syncBoard(state.notebook?.board ?? {});
    if (state.route === 'cast') {
      void stage.showCharacters([state.selectedCast], 'cast', 'neutral');
    } else {
      stage.select(state.route);
      const hideWitness = state.route === 'establishing' && state.introStep !== null && state.introStep < 2;
      const seated = hideWitness ? null : selectSeatedWitness(state);
      void stage.showCharacters(seated ? [seated] : [], 'desk', selectActiveMood(state));
    }
  }, [state.route, state.introStep, state.selectedCast, state.witness, state.stance, state.notebook]);

  useEffect(() => {
    notifyLayout();
  }, [state.panelLayout, state.route, notifyLayout]);

  // Scroll behavior: reset on explicit nav, scroll to bottom on Interview updates
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (state.scrollResetToken > 0) {
      panel.scrollTop = 0;
    } else if (state.route === 'witness') {
      panel.scrollTop = panel.scrollHeight;
    }
  }, [state.scrollResetToken, state.route, state.notebook?.transcript, state.asyncStatus]);

  // Global keyboard shortcuts (1–8 views, Esc / 0)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current.confirmModal !== null) return;
      const target = e.target as HTMLElement | null;
      if (target && target.matches('input, textarea, select, [contenteditable="true"]')) return;
      if (target?.getAttribute('role') === 'combobox' || target?.getAttribute('role') === 'listbox') return;

      const n = Number(e.key);
      if (!e.ctrlKey && !e.metaKey && !e.altKey && n >= 1 && n <= 8) {
        const dest = NAV_ROUTES[n];
        if (dest) {
          e.preventDefault();
          navigate(dest, true);
        }
        return;
      }

      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (stateRef.current.route === 'establishing' && stateRef.current.introStep !== null) {
          if (target?.matches('button, a')) return;
          e.preventDefault();
          playSound(stateRef.current.introStep === 1 ? 'token' : 'paper');
          dispatch({ type: 'INTRO_NEXT' });
          window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0);
          return;
        }
      }

      if (e.key === 'Escape' || e.key === '0') {
        if (stateRef.current.pinOpen) {
          e.preventDefault();
          dispatch({ type: 'SET_PIN_OPEN', open: false });
        } else if (stateRef.current.introStep !== null && e.key === 'Escape') {
          e.preventDefault();
          playSound('paper');
          dispatch({ type: 'INTRO_SKIP' });
          window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0);
        } else if (stateRef.current.route !== 'establishing') {
          e.preventDefault();
          playSound('tab');
          dispatch({ type: 'ESCAPE_PRESSED' });
          window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, playSound]);

  const executeInterview = useCallback(
    async (command: InterviewCommand, isRetry = false) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (isRetry) {
        if (!canRetryInterview(stateRef.current)) return;
        dispatch({ type: 'RETRY_INTERVIEW' });
      } else {
        if (!canStartAsync(stateRef.current)) return;
        dispatch({ type: 'START_INTERVIEW', command });
      }
      playSound('send');

      try {
        await runInterviewTurn(engine, command, defaultMinicoBaseUrl());
        const nextNotebook = engine.getNotebook(stateRef.current.witness, lastReportRef.current);
        const offerToast =
          nextNotebook.offered && stateRef.current.witness === 'june'
            ? { type: 'ok' as const, text: 'Confidentiality offer available.' }
            : null;
        dispatch({
          type: 'OP_SUCCEEDED',
          notebook: nextNotebook,
          toast: offerToast,
          clearQuestion: command.mode === 'ask',
        });
        playSound(command.mode === 'reconstruct' || command.mode === 'confront' ? 'token' : 'reply');
      } catch (err) {
        dispatch({
          type: 'OP_FAILED',
          error: err instanceof Error ? err.message : String(err),
          modelOffline: isMinicoConnectivityError(err),
        });
        playSound('error');
      }
    },
    [playSound],
  );

  const handleSearch = useCallback(
    (leadId: string) => {
      const engine = engineRef.current;
      if (!engine || !canStartAsync(stateRef.current)) return;
      dispatch({ type: 'START_SEARCH' });
      try {
        const { addedIds, firstAddedId } = engine.search(leadId);
        const nextNotebook = engine.getNotebook(stateRef.current.witness, lastReportRef.current);
        const discoveryCards = addedIds
          .map((id) => nextNotebook.cards.find((c) => c.id === id))
          .filter((c): c is NonNullable<typeof c> => Boolean(c));
        dispatch({
          type: 'OP_SUCCEEDED',
          notebook: nextNotebook,
          selectedCard: firstAddedId ?? undefined,
          discovery: discoveryCards.length > 0 ? { leadId, cards: discoveryCards } : null,
          toast: null,
        });
        playSound(addedIds.length > 0 ? 'discover' : 'paper');
      } catch (err) {
        dispatch({
          type: 'OP_FAILED',
          error: err instanceof Error ? err.message : String(err),
        });
        playSound('error');
      }
    },
    [playSound],
  );

  const handleSubmitBoard = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !canStartAsync(stateRef.current)) return;
    dispatch({ type: 'START_RECONSTRUCT' });
    try {
      engine.reconstruct({
        id: 'arthur',
        placements: selectDraftPlacements(stateRef.current),
        cards: stateRef.current.pinned,
        stance: stateRef.current.stance,
      });
      dispatch({
        type: 'OP_SUCCEEDED',
        notebook: engine.getNotebook(stateRef.current.witness, lastReportRef.current),
        toast: { type: 'ok', text: 'Reconstruction saved.' },
      });
      playSound('token');
    } catch (err) {
      dispatch({
        type: 'OP_FAILED',
        error: err instanceof Error ? err.message : String(err),
      });
      playSound('error');
    }
  }, [playSound]);

  const handlePreviewReport = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !canStartAsync(stateRef.current)) return;
    dispatch({ type: 'START_SEARCH' });
    try {
      lastReportRef.current = engine.preview(stateRef.current.selectedFindings);
      dispatch({
        type: 'OP_SUCCEEDED',
        notebook: engine.getNotebook(stateRef.current.witness, lastReportRef.current),
      });
      playSound('paper');
    } catch (err) {
      dispatch({
        type: 'OP_FAILED',
        error: err instanceof Error ? err.message : String(err),
      });
      playSound('error');
    }
  }, [playSound]);

  const handleConfirmModal = useCallback(() => {
    const engine = engineRef.current;
    const modal = stateRef.current.confirmModal;
    if (!engine || !modal) return;
    dispatch({ type: 'BEGIN_CONFIRM_ACTION' });
    try {
      let okText = '';
      let sfx: SoundName = 'paper';
      if (modal.kind === 'rewind') {
        engine.rewind(modal.witnessId);
        okText = 'Second pass started.';
      } else if (modal.kind === 'accept') {
        engine.accept();
        okText = 'Confidentiality promise recorded.';
        sfx = 'discover';
      } else if (modal.kind === 'decline') {
        engine.decline();
        okText = 'Offer declined.';
      } else if (modal.kind === 'file') {
        const { report } = engine.file(modal.findings);
        lastReportRef.current = report;
        okText = 'Report filed.';
        sfx = 'stamp';
      }
      dispatch({
        type: 'OP_SUCCEEDED',
        notebook: engine.getNotebook(stateRef.current.witness, lastReportRef.current),
        toast: { type: 'ok', text: okText },
      });
      playSound(sfx);
    } catch (err) {
      dispatch({
        type: 'OP_FAILED',
        error: err instanceof Error ? err.message : String(err),
      });
      playSound('error');
    }
  }, [playSound]);

  const handleSendComposer = useCallback(() => {
    const s = stateRef.current;
    if (s.mode === 'ask' && new TextEncoder().encode(s.question).length > 500) {
      dispatch({
        type: 'SET_TOAST',
        toast: { type: 'error', text: 'Question exceeds 500 bytes.' },
      });
      return;
    }
    void executeInterview({
      mode: s.mode,
      id: s.witness,
      stance: s.stance,
      show: s.pinned,
      question: s.mode === 'ask' ? s.question.trim() : '',
      slot: s.mode === 'confront' ? s.confrontSlot : '',
    });
  }, [executeInterview]);

  const busy = state.asyncStatus !== 'idle';
  const interviewBusy = state.asyncStatus === 'interviewing';
  const modelDisplay = selectModelDisplay(state);

  const meta =
    state.route === 'witness'
      ? `Pass ${state.notebook?.witnesses.find((w) => w.id === state.witness)?.pass ?? 1}`
      : state.route === 'evidence'
        ? `${state.notebook?.cards.length ?? 0} items`
        : state.route === 'cast'
          ? '10 models'
          : '';

  const viewportClass =
    'viewport' +
    (state.panelLayout === 'collapsed'
      ? ' collapsed'
      : state.panelLayout === 'sheet_expanded'
        ? ' sheet-expanded'
        : '');

  return (
    <TooltipProvider delayDuration={250}>
      <a className="skip" href="#panel">
        Skip to notebook
      </a>

      <div className={viewportClass} id="viewport">
        <section
          ref={stageElRef}
          className="stage static-active"
          aria-label="Alderbrook Civic Hall investigation desk"
        >
          <img
            className="fallback-frame visible"
            alt="Investigation desk view"
            src="/fallback/establishing.webp"
          />
          <img className="fallback-frame" alt="" aria-hidden="true" />
          <canvas aria-label="Interactive 3D scene" tabIndex={-1} />
          <div className="stage-grade" aria-hidden="true" />
          <div className="stage-grain" aria-hidden="true" />
        </section>

        <DeskTooltip tooltip={state.hoverTooltip} />

        <CanvasHud
          modelHealth={modelDisplay.health}
          modelMessage={modelDisplay.message}
          renderMode={state.renderMode}
          muted={state.muted}
          progressMessage={state.progressMessage}
          onToggleMute={() => {
            const next = !state.muted;
            soundRef.current?.setMuted(next);
            dispatch({ type: 'SET_MUTED', muted: next });
            if (!next) playSound('tab');
          }}
          onSetRenderMode={(mode) => {
            playSound('tab');
            stageRef.current?.setRenderMode(mode);
          }}
        />

        <Workbench
          route={state.route}
          meta={meta}
          toast={state.toast}
          panelRef={panelRef}
          workbenchRef={workbenchRef}
          onNavigate={navigate}
          onCollapse={() => {
            playSound('tab');
            dispatch({ type: 'SET_PANEL_LAYOUT', layout: 'collapsed' });
          }}
          onReopen={() => {
            playSound('tab');
            dispatch({ type: 'SET_PANEL_LAYOUT', layout: 'open' });
          }}
          onToggleSheet={() => {
            playSound('tab');
            dispatch({ type: 'TOGGLE_SHEET_EXPANDED' });
            window.setTimeout(notifyLayout, 240);
          }}
          onDismissToast={() => dispatch({ type: 'DISMISS_TOAST' })}
        >
          {state.route === 'establishing' && (
            <DeskView
              notebook={state.notebook}
              introStep={state.introStep}
              onIntroNext={() => {
                playSound(state.introStep === 1 ? 'token' : 'paper');
                dispatch({ type: 'INTRO_NEXT' });
                window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0);
              }}
              onIntroSkip={() => {
                playSound('paper');
                dispatch({ type: 'INTRO_SKIP' });
                window.setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 0);
              }}
              onNavigate={(r) => navigate(r, true)}
            />
          )}
          {state.route === 'leads' && (
            <LeadsView
              notebook={state.notebook}
              lastDiscovery={state.lastDiscovery}
              busy={busy}
              onSearch={handleSearch}
              onGateMistake={() => playSound('error')}
              onDismissDiscovery={() => dispatch({ type: 'DISMISS_DISCOVERY' })}
              onOpenEvidence={(cardId) => {
                playSound('paper');
                dispatch({ type: 'SELECT_CARD', cardId });
                navigate('evidence', true);
              }}
              onAttachAndInterview={(cardIds) => {
                playSound('token');
                dispatch({ type: 'PIN_CARDS', cardIds });
                navigate('witness', true);
              }}
            />
          )}
          {state.route === 'evidence' && (
            <EvidenceView
              notebook={state.notebook}
              selectedCard={state.selectedCard}
              onSelectCard={(cardId) => {
                playSound('paper');
                dispatch({ type: 'SELECT_CARD', cardId });
              }}
              onViewCast={(castId: CastId) => {
                playSound('tab');
                dispatch({ type: 'SELECT_CAST', castId, openCastView: true });
              }}
            />
          )}
          {state.route === 'board' && (
            <BoardView
              notebook={state.notebook}
              draftBoard={state.draftBoard}
              confrontSlot={state.confrontSlot}
              pinnedCount={state.pinned.length}
              busy={busy}
              interviewBusy={interviewBusy}
              onChangeSlot={(slot: SlotId, value: string) =>
                dispatch({ type: 'SET_DRAFT_SLOT', slot, value })
              }
              onChangeConfrontSlot={(slot: SlotId) =>
                dispatch({ type: 'SET_CONFRONT_SLOT', slot })
              }
              onConfront={() =>
                void executeInterview({
                  mode: 'confront',
                  id: 'arthur',
                  stance: state.stance,
                  show: state.pinned,
                  slot: state.confrontSlot,
                  question: '',
                })
              }
              onAskArthurReconstruct={() =>
                void executeInterview({
                  mode: 'reconstruct',
                  id: 'arthur',
                  stance: state.stance,
                  show: state.pinned,
                  slot: '',
                  question: '',
                })
              }
              onSubmitBoard={handleSubmitBoard}
              onRequestRewind={(witnessId) =>
                dispatch({
                  type: 'REQUEST_CONFIRM',
                  modal: {
                    kind: 'rewind',
                    witnessId,
                    title: 'Start second pass?',
                    message:
                      'Unverified placements reset. Collected exhibits and signed statements stay preserved.',
                    okLabel: 'Start pass 2',
                  },
                })
              }
            />
          )}
          {state.route === 'witness' && (
            <InterviewView
              notebook={state.notebook}
              witness={state.witness}
              busy={busy}
              interviewBusy={interviewBusy}
              canRetry={canRetryInterview(state)}
              onSelectWitness={(id: WitnessId) => {
                playSound('tab');
                dispatch({ type: 'SELECT_WITNESS', witnessId: id });
              }}
              onAskStarter={(q) => {
                dispatch({ type: 'SET_MODE', mode: 'ask' });
                dispatch({ type: 'SET_QUESTION', question: q });
                void executeInterview({
                  mode: 'ask',
                  id: state.witness,
                  stance: state.stance,
                  show: state.pinned,
                  question: q,
                  slot: '',
                });
              }}
              onRequestAccept={() =>
                dispatch({
                  type: 'REQUEST_CONFIRM',
                  modal: {
                    kind: 'accept',
                    title: 'Accept confidentiality?',
                    message:
                      'Public naming of June Bell will be blocked by Blood. Her signed correction stays private.',
                    okLabel: 'Accept',
                  },
                })
              }
              onRequestDecline={() =>
                dispatch({
                  type: 'REQUEST_CONFIRM',
                  modal: {
                    kind: 'decline',
                    title: 'Decline offer?',
                    message: 'Independent corroboration remains open.',
                    okLabel: 'Decline',
                  },
                })
              }
              onRetry={() => {
                if (state.lastInterview) {
                  void executeInterview(state.lastInterview.command, true);
                }
              }}
            />
          )}
          {state.route === 'compare' && (
            <CompareView
              notebook={state.notebook}
              witness={state.witness}
              busy={busy}
              onRequestRewind={(witnessId) =>
                dispatch({
                  type: 'REQUEST_CONFIRM',
                  modal: {
                    kind: 'rewind',
                    witnessId,
                    title: 'Start second pass?',
                    message:
                      'Unverified placements reset. Collected exhibits and signed statements stay preserved.',
                    okLabel: 'Start pass 2',
                  },
                })
              }
            />
          )}
          {state.route === 'timeline' && <TimelineView notebook={state.notebook} />}
          {state.route === 'report' && (
            <ReportView
              notebook={state.notebook}
              selectedFindings={state.selectedFindings}
              busy={busy}
              onToggleFinding={(findingId) => dispatch({ type: 'TOGGLE_FINDING', findingId })}
              onPreview={handlePreviewReport}
              onRequestFile={() => {
                if (!canFileReport(state)) return;
                dispatch({
                  type: 'REQUEST_CONFIRM',
                  modal: {
                    kind: 'file',
                    findings: state.selectedFindings,
                    title: 'File public report?',
                    message:
                      'Blood validates each selected finding against your collected evidence.',
                    okLabel: 'File report',
                  },
                });
              }}
            />
          )}
          {state.route === 'cast' && (
            <CastView
              selectedCast={state.selectedCast}
              onSelectCast={(castId) => {
                playSound('tab');
                dispatch({ type: 'SELECT_CAST', castId });
              }}
            />
          )}
        </Workbench>

        {state.route === 'witness' && (
          <InterviewComposer
            notebook={state.notebook}
            witness={state.witness}
            mode={state.mode}
            stance={state.stance}
            question={state.question}
            confrontSlot={state.confrontSlot}
            pinned={state.pinned}
            pinOpen={state.pinOpen}
            canSend={canSendInterview(state)}
            interviewBusy={interviewBusy}
            inputRef={inputRef}
            onChangeQuestion={(question) => dispatch({ type: 'SET_QUESTION', question })}
            onChangeMode={(mode) => dispatch({ type: 'SET_MODE', mode })}
            onChangeStance={(stance) => dispatch({ type: 'SET_STANCE', stance })}
            onSetPinOpen={(open) => dispatch({ type: 'SET_PIN_OPEN', open })}
            onTogglePin={(cardId) => dispatch({ type: 'TOGGLE_PIN', cardId })}
            onUnpin={(cardId) => dispatch({ type: 'UNPIN', cardId })}
            onSend={handleSendComposer}
          />
        )}

        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {state.announcement}
        </div>

        <ConfirmDialog
          modal={state.confirmModal}
          onCancel={() => dispatch({ type: 'CANCEL_CONFIRM' })}
          onConfirm={handleConfirmModal}
        />
      </div>

      <span className="sr-only">{WITNESS_NAME[state.witness]}</span>
    </TooltipProvider>
  );
}
