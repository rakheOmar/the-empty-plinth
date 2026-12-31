import { BrowserModelDialog } from '@/components/BrowserModelDialog';
import { StartupOverlay } from '@/components/StartupOverlay';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import type { CastId, InterviewCommand, SlotId, WitnessId } from '@/types/game';
import type { SoundEngine, SoundName } from '@/lib/sound';
import { cueForAcceptedEvent, playCueSafely } from '@/lib/game-audio-feedback';
import { restoreFocusAfterRemoval } from '@/lib/control-focus';
import { isShareableExhibit } from '@/lib/evidence-access';
import { challengeEvidence } from '@/lib/board-proof';
import { getWitnessReferrals } from '@/lib/witness-referrals';
import { CAST_ROSTER, FIRST_LEAD_SEARCH_ID, MAX_QUESTION_BYTES, questionByteLength } from '@/lib/constants';
import { canFileReport, canRetryInterview, canSendInterview, canStartAsync, canStartNewCase, canReloadSavedCase, canRetryCaseSave, SAVE_RETRY_FAILED_MESSAGE, isCaseClosed, isCurrentWitnessInterviewing, selectModelDisplay, selectSeatedWitness, type GameEvent } from '@/state/game-machine';
import { useGameState } from '@/state/use-game-state';
import { useGameRuntime } from '@/hooks/use-game-runtime';
import { useStartupPreload } from '@/hooks/use-startup-preload';
import { useNotebookNavigation } from '@/hooks/use-notebook-navigation';
import { computeProgressSnapshot, createTracker, type TrackingConsent } from '@/lib/tracker';
import { CanvasHud } from '@/components/CanvasHud';
import { DeskTooltip } from '@/components/DeskTooltip';
import { Workbench } from '@/components/Workbench';
import { DeskView } from '@/components/DeskView';
import { LeadsView } from '@/components/LeadsView';
import { EvidenceView } from '@/components/EvidenceView';
import { BoardView } from '@/components/BoardView';
import { InterviewView } from '@/components/InterviewView';
import { InterviewComposer } from '@/components/InterviewComposer';
import { InterviewPendingControl } from '@/components/InterviewPendingControl';
import { ToastBanner } from '@/components/ToastBanner';
import { CompareView } from '@/components/CompareView';
import { TimelineView } from '@/components/TimelineView';
import { ReportActions, ReportView } from '@/components/ReportView';
import { CastView } from '@/components/CastView';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export default function App() {
  const { state, stateRef, dispatch } = useGameState();
  const stageElRef = useRef<HTMLElement | null>(null);
  const workbenchRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const playSound = useCallback((name: SoundName) => {
    const sound = soundRef.current;
    if (sound) playCueSafely(sound.play, name);
  }, []);
  const dispatchCue = useCallback((event: GameEvent) => {
    const before = stateRef.current;
    const accepted = dispatch(event);
    if (accepted) {
      const cue = cueForAcceptedEvent(event, before, stateRef.current);
      if (cue) playSound(cue);
    }
    return accepted;
  }, [dispatch, playSound, stateRef]);
  const { navigate, advanceIntro, skipIntro, reviewReferralPass } = useNotebookNavigation({
    state, stateRef, panelRef, dispatch, play: playSound,
  });
  const [modelOpen, setModelOpen] = useState(false);
  const { operations, setRenderMode, clearSavedCase, retrySave, local, modelStatus } = useGameRuntime({
    state, stateRef, dispatch, stageElRef, workbenchRef, navigate, soundRef,
  });
  const startup = useStartupPreload({
    engineLifecycle: state.engineLifecycle,
    local,
    modelStatus,
  });
  const tracker = useMemo(() => createTracker(), []);
  const [trackingConsent, setTrackingConsent] = useState<TrackingConsent>(() => tracker.getConsent());
  const overlayOpen = !startup.dismissed;
  const handleTrackingConsent = useCallback((consent: 'granted' | 'denied') => {
    tracker.setConsent(consent);
    setTrackingConsent(consent);
  }, [tracker]);
  const handleEnterGame = useCallback(() => {
    tracker.trackStartupReady({
      renderMode: stateRef.current.renderMode,
      minicoPhase: local ? modelStatus.phase : 'server',
      elapsedMs: startup.getElapsedMs(),
    });
    startup.dismiss();
    requestAnimationFrame(() => {
      if (stateRef.current.panelLayout === 'collapsed') document.getElementById('reopen-panel')?.focus({ preventScroll: true });
      else panelRef.current?.focus({ preventScroll: true });
    });
  }, [tracker, stateRef, local, modelStatus.phase, startup]);

  useEffect(() => {
    if (overlayOpen) return;
    tracker.trackRoute(state.route);
  }, [overlayOpen, tracker, state.route]);

  useEffect(() => {
    if (state.engineLifecycle !== 'ready') return;
    tracker.trackProgress(computeProgressSnapshot(stateRef.current));
  }, [tracker, state.engineLifecycle, state.route, state.notebook, stateRef]);

  const focusPreparedDraft = () => {
    const prepared = stateRef.current;
    requestAnimationFrame(() => {
      const current = stateRef.current;
      if (current.route !== 'witness' || current.witness !== prepared.witness || current.mode !== prepared.mode ||
          current.questionRevision !== prepared.questionRevision || isCaseClosed(current)) return;
      const target = current.mode === 'ask' ? document.getElementById('question') : panelRef.current;
      target?.focus();
    });
  };
  const openModel = local ? () => setModelOpen(true) : undefined;
  const needsModel = local && modelStatus.phase !== 'ready';
  const executeInterview = (command: InterviewCommand) => {
    if (needsModel) return openModel?.();
    return operations.execute({ kind: 'interview', command });
  };
  const handleSendComposer = () => {
    const s = stateRef.current;
    if (!canSendInterview(s)) return;
    if (s.mode === 'ask' && questionByteLength(s.question) > MAX_QUESTION_BYTES) {
      dispatchCue({ type: 'SET_TOAST', toast: { type: 'error', text: `Question exceeds ${MAX_QUESTION_BYTES} bytes.` } });
      return;
    }
    void executeInterview({
      mode: s.mode, id: s.witness, stance: s.stance, show: s.pinned,
      question: s.mode === 'ask' ? s.question.trim() : '',
      slot: s.mode === 'confront' ? s.confrontSlot : '',
    });
  };
  const requestRewind = (witnessId: WitnessId) => dispatch({
    type: 'REQUEST_CONFIRM',
    modal: {
      kind: 'rewind', witnessId, title: 'Start second pass?',
      message: 'Unverified placements reset. Collected exhibits and signed statements stay preserved.',
      okLabel: 'Start pass 2',
    },
  });

  const requestFile = () => {
    const current = stateRef.current;
    if (!canFileReport(current)) return;
    dispatch({
      type: 'REQUEST_CONFIRM',
      modal: {
        kind: 'file', findings: current.selectedFindings, title: 'File report and close case?',
        message: 'Only the selected verified findings will go on the public record. Filing ends this investigation permanently; you may still review the case file.',
        okLabel: 'File and close',
      },
    });
  };

  const closed = isCaseClosed(state);
  const saveBlocked = state.saveStatus.kind === 'blocked';
  const showGame = state.engineLifecycle === 'ready' && !saveBlocked;
  const requestNewCase = () => {
    if (!canStartNewCase(stateRef.current)) return;
    dispatch({
      type: 'REQUEST_CONFIRM',
      modal: {
        kind: 'new-case', title: 'Start a new investigation?',
        message: 'This replaces the saved case on this browser with a fresh investigation. Its collected records, testimony and any filed report will be removed from this local save.',
        okLabel: 'Start new case',
      },
    });
  };
  const requestReloadSaved = () => {
    if (!canReloadSavedCase(stateRef.current)) return;
    dispatch({
      type: 'REQUEST_CONFIRM',
      modal: {
        kind: 'reload-case', title: 'Reload the saved case?',
        message: 'This discards any unsaved progress in this tab and opens the newer local checkpoint.',
        okLabel: 'Reload saved case',
      },
    });
  };
  const handleRetrySave = () => {
    if (!canRetryCaseSave(stateRef.current)) return;
    const focused = document.activeElement?.id === 'retry-case-save';
    if (!retrySave() && canRetryCaseSave(stateRef.current)) {
      dispatch({ type: 'SET_TOAST', toast: { type: 'error', text: SAVE_RETRY_FAILED_MESSAGE } });
    }
    if (!focused || stateRef.current.saveStatus.retryable) return;
    requestAnimationFrame(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      if (stateRef.current.panelLayout === 'collapsed') document.getElementById('reopen-panel')?.focus({ preventScroll: true });
      else panelRef.current?.focus({ preventScroll: true });
    });
  };
  const handleConfirm = () => {
    const current = stateRef.current;
    if (current.confirmModal?.kind === 'new-case') {
      if (current.engineLifecycle === 'ready' && current.saveStatus.kind !== 'conflict' && current.asyncStatus === 'confirming' && !current.notebookRefreshRequired) {
        if (clearSavedCase()) window.location.reload();
        else {
          dispatch({ type: 'CANCEL_CONFIRM' });
          dispatch({ type: 'SET_TOAST', toast: { type: 'error', text: 'Could not verify that the previous local save was cleared. No new investigation was started.' } });
        }
      } else {
        dispatch({ type: 'CANCEL_CONFIRM' });
      }
      return;
    }
    if (current.confirmModal?.kind === 'reload-case') {
      if (current.saveStatus.kind === 'conflict' && current.asyncStatus === 'confirming') window.location.reload();
      return;
    }
    void operations.execute({ kind: 'confirm' });
  };

  useEffect(() => {
    if (!closed || state.route !== 'report') return;
    const id = requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [closed, state.route, state.notebookRefreshRequired]);

  const busy = !showGame || state.asyncStatus !== 'idle' || state.notebookRefreshRequired;
  const interviewBusy = state.asyncStatus === 'interviewing';
  const canPrepareWhileInterviewing = !closed && interviewBusy && state.lastInterview?.status === 'running' && !state.notebookRefreshRequired;
  const modelDisplay = selectModelDisplay(state);
  if (local && !interviewBusy) {
    modelDisplay.health = modelStatus.phase === 'ready' ? 'online' : 'offline';
    modelDisplay.message = modelStatus.phase === 'ready' ? 'Minico ready'
      : modelStatus.phase === 'loading' ? modelStatus.percent === 100 ? 'Starting GPU' : `Minico ${modelStatus.percent}%`
      : modelStatus.phase === 'error' ? 'Retry Minico' : 'Enable AI';
  }
  const interviewId = interviewBusy ? state.activeOperationId : null;
  const cancelControlRef = useCallback((node: HTMLButtonElement | null) => {
    if (!node) return;
    return () => restoreFocusAfterRemoval(node, () => stateRef.current.panelLayout === 'collapsed'
      ? node.ownerDocument.getElementById('reopen-panel') : panelRef.current);
  }, [stateRef]);
  const operationControl = interviewId !== null && state.lastInterview?.status === 'running' ? (
    <InterviewPendingControl
      witness={state.lastInterview.command.id}
      cancelRef={cancelControlRef}
      onCancel={operations.canCancelInterview(interviewId) ? () => { operations.cancelInterview(interviewId); } : undefined}
    />
  ) : null;

  const routeMeta =
    closed ? 'Case closed' :
    state.route === 'witness'
      ? `Pass ${state.notebook?.witnesses.find((w) => w.id === state.witness)?.pass ?? 1}`
      : state.route === 'evidence'
        ? `${state.notebook?.cards.length ?? 0} items`
        : state.route === 'cast'
          ? `${CAST_ROSTER.length} figures`
          : '';
  const saveMeta = state.saveStatus.kind === 'saved' ? (routeMeta ? 'Saved' : 'Saved locally')
    : state.saveStatus.kind === 'blocked' ? 'Save blocked'
    : state.saveStatus.kind === 'unavailable' || state.saveStatus.kind === 'conflict' ? 'Not saved'
    : '';
  const meta = [routeMeta, saveMeta].filter(Boolean).join(' · ');

  const viewportClass =
    'viewport case-shell' +
    (state.panelLayout === 'collapsed'
      ? ' collapsed'
      : state.panelLayout === 'sheet_expanded'
        ? ' sheet-expanded'
        : '');

  return (
    <TooltipProvider delayDuration={250}>
      <a className="skip" hidden={overlayOpen || undefined} href={state.panelLayout === 'collapsed' ? '#reopen-panel' : '#panel'}>
        Skip to notebook
      </a>

      <div className={viewportClass} id="viewport" data-route={state.route} inert={overlayOpen || undefined}>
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
        </section>

        <DeskTooltip tooltip={state.hoverTooltip} />

        <CanvasHud
          route={state.route}
          modelHealth={modelDisplay.health}
          modelMessage={modelDisplay.message}
          onModelClick={openModel}
          renderMode={state.renderMode}
          renderReason={state.renderReason}
          muted={state.muted}
          progressMessage={state.progressMessage}
          operationControl={state.panelLayout === 'collapsed' ? operationControl ?? (state.toast?.type === 'info' ? <ToastBanner toast={state.toast} onDismiss={() => dispatch({ type: 'DISMISS_TOAST' })} /> : null) : null}
          onToggleMute={() => {
            const next = !state.muted;
            soundRef.current?.setMuted(next);
            dispatch({ type: 'SET_MUTED', muted: next });
            if (!next) playSound('tab');
          }}
          onSetRenderMode={(mode) => {
            playSound('tab');
            setRenderMode(mode);
          }}
        />

        <Workbench
          route={state.route}
          layout={state.panelLayout}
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
            dispatch({ type: 'SET_PANEL_LAYOUT', layout: stateRef.current.readingLayout });
          }}
          onToggleSheet={() => {
            playSound('tab');
            dispatch({ type: 'TOGGLE_SHEET_EXPANDED' });
          }}
          onDismissToast={() => dispatch({ type: 'DISMISS_TOAST' })}
          operationControl={state.panelLayout === 'collapsed' ? null : operationControl}
          composer={showGame && !closed && state.route === 'witness' ? (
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
              onChangeQuestion={(question) => dispatch({ type: 'SET_QUESTION', question })}
              onChangeMode={(mode) => dispatchCue({ type: 'SET_MODE', mode })}
              onChangeStance={(stance) => dispatchCue({ type: 'SET_STANCE', stance })}
              onSetPinOpen={(open) => dispatch({ type: 'SET_PIN_OPEN', open })}
              onTogglePin={(cardId) => dispatchCue({ type: 'TOGGLE_PIN', cardId })}
              onUnpin={(cardId) => dispatchCue({ type: 'UNPIN', cardId })}
              canClearPins={canStartAsync(state)}
              onClearPins={() => dispatchCue({ type: 'CLEAR_PINS', witnessId: state.witness, expectedIds: state.pinned })}
              onSend={handleSendComposer}
            />
          ) : showGame && !closed && state.route === 'report' ? (
            <ReportActions
              busy={busy}
              hasNotebook={Boolean(state.notebook && !state.notebookRefreshRequired)}
              hasSelection={state.selectedFindings.length > 0}
              onPreview={() => void operations.execute({ kind: 'preview' })}
              onRequestFile={requestFile}
            />
          ) : null}
        >
          {state.engineLifecycle === 'booting' && (
            <section className="case-save-notice" role="status">
              <strong>Opening case file…</strong>
              <p>Checking the local investigation record.</p>
            </section>
          )}
          {state.engineLifecycle === 'fatal_error' && (
            <section className="case-save-notice" role="alert">
              <strong>Case file unavailable</strong>
              <p>The investigation could not be opened. Any existing local save has not been replaced.</p>
              <Button type="button" variant="secondary" onClick={() => window.location.reload()}>Retry loading</Button>
            </section>
          )}
          {(saveBlocked || state.saveStatus.kind === 'unavailable' || state.saveStatus.kind === 'conflict') && (
            <section className="case-save-notice" role="alert">
              <strong>{saveBlocked ? 'Saved case needs attention' : state.saveStatus.kind === 'conflict' ? 'Local save changed' : 'Local autosave unavailable'}</strong>
              <p>{state.saveStatus.message}</p>
              {saveBlocked && <Button type="button" variant="secondary" disabled={!canStartNewCase(state)} onClick={requestNewCase}>Start new investigation</Button>}
              {state.saveStatus.kind === 'conflict' && <Button type="button" variant="secondary" disabled={!canReloadSavedCase(state)} onClick={requestReloadSaved}>Reload saved case</Button>}
              {state.saveStatus.kind === 'unavailable' && state.saveStatus.retryable && <Button id="retry-case-save" type="button" variant="secondary" disabled={!canRetryCaseSave(state)} onClick={handleRetrySave}>Retry save</Button>}
            </section>
          )}
          {state.notebookRefreshRequired && (
            <section className="investigation-actions" aria-label="Notebook refresh required">
              <Button type="button" disabled={state.asyncStatus !== 'idle'}
                onClick={() => void operations.execute({ kind: 'refresh' })}>
                Refresh notebook
              </Button>
            </section>
          )}
          {showGame && state.route === 'establishing' && (
            <DeskView
              closed={closed}
              notebook={state.notebook}
              introStep={state.introStep}
              seatedWitness={selectSeatedWitness(state)}
              renderMode={state.renderMode}
              onIntroNext={advanceIntro}
              onIntroSkip={skipIntro}
              onNavigate={(r) => navigate(r, true, r === 'leads' ? FIRST_LEAD_SEARCH_ID : undefined)}
              onStartNewCase={requestNewCase}
              newCaseDisabled={!canStartNewCase(state)}
            />
          )}
          {showGame && state.route === 'leads' && (
            <LeadsView
              closed={closed}
              notebook={state.notebook}
              lastDiscovery={state.lastDiscovery}
              busy={busy}
              canPrepareWhileInterviewing={canPrepareWhileInterviewing}
              onSearch={(leadId) => void operations.execute({ kind: 'search', leadId })}
              onGateMistake={() => playSound('error')}
              onDismissDiscovery={() => dispatch({ type: 'DISMISS_DISCOVERY' })}
              onReviewReferralPass={reviewReferralPass}
              onOpenEvidence={(cardId) => {
                dispatchCue({ type: 'SELECT_CARD', cardId });
                navigate('evidence', true);
              }}
              onAttachAndInterview={(cardIds) => {
                if (!canStartAsync(stateRef.current)) return;
                dispatchCue({ type: 'PIN_CARDS', cardIds });
                navigate('witness', true);
              }}
            />
          )}
          {showGame && state.route === 'evidence' && (
            <EvidenceView
              notebook={state.notebook}
              selectedCard={state.selectedCard}
              closed={closed}
              busy={busy}
              pinned={state.pinned}
              onTogglePin={(cardId) => {
                if (!canStartAsync(stateRef.current) || !isShareableExhibit(stateRef.current.notebook, cardId)) return;
                dispatchCue({ type: 'TOGGLE_PIN', cardId });
              }}
              witness={state.witness}
              onPrepareQuestion={(cardId) => {
                if (dispatchCue({ type: 'PREPARE_SINGLE_EXHIBIT', cardId, witnessId: state.witness })) {
                  focusPreparedDraft();
                }
              }}
              onPreparePair={(action) => {
                if (dispatchCue({ type: 'PREPARE_EXHIBIT_PAIR', firstId: action.cardIds[0], secondId: action.cardIds[1],
                    expected: { kind: action.kind, witnessId: action.witnessId, mode: action.mode } })) {
                  focusPreparedDraft();
                }
              }}
              onSelectCard={(cardId) => {
                dispatchCue({ type: 'SELECT_CARD', cardId });
              }}
              onViewCast={(castId: CastId) => {
                dispatch({ type: 'SELECT_CAST', castId });
                navigate('cast', true);
              }}
            />
          )}
          {showGame && state.route === 'board' && (
            <BoardView
              closed={closed}
              notebook={state.notebook}
              draftBoard={state.draftBoard}
              boardView={state.boardView}
              onBoardViewChange={(view) => dispatch({ type: 'SET_BOARD_VIEW', view })}
              confrontSlot={state.confrontSlot}
              pinned={state.pinned}
              onTogglePin={(cardId) => dispatchCue({ type: 'TOGGLE_PIN', cardId })}
              onOpenLeads={() => navigate('leads', true)}
              busy={busy}
              canEditSketchWhileInterviewing={canPrepareWhileInterviewing}
              onChangeSlot={(slot: SlotId, value: string) =>
                dispatchCue({ type: 'SET_DRAFT_SLOT', slot, value })
              }
              onChangeConfrontSlot={(slot: SlotId) =>
                dispatchCue({ type: 'SET_CONFRONT_SLOT', slot })
              }
              onConfront={() => {
                const relevant = state.notebook
                  ? challengeEvidence(state.notebook, state.confrontSlot, state.pinned).cards
                      .map((card) => card.id)
                      .filter((id) => state.pinned.includes(id))
                  : [];
                void executeInterview({
                  mode: 'confront',
                  id: 'arthur',
                  stance: state.stance,
                  show: relevant.length > 0 ? relevant : state.pinned,
                  slot: state.confrontSlot,
                  question: '',
                });
              }}
              onAskArthurReconstruct={() =>
                void executeInterview({
                  mode: 'reconstruct',
                  id: 'arthur',
                  stance: state.stance,
                  show: [],
                  slot: '',
                  question: '',
                })
              }
              onSubmitBoard={() => void operations.execute({ kind: 'save-sketch' })}
              onRequestRewind={requestRewind}
            />
          )}
          {showGame && state.route === 'witness' && (
            <InterviewView
              closed={closed}
              notebook={state.notebook}
              witness={state.witness}
              busy={busy}
              interviewBusy={isCurrentWitnessInterviewing(state)}
              pendingQuestion={state.lastInterview?.command.question}
              canRetry={canRetryInterview(state)}
              modelHealth={modelDisplay.health}
              modelAction={needsModel ? openModel : undefined}
              modelLabel={modelDisplay.message}
              onOpenLeads={() => navigate('leads', true)}
              onFollowReferral={(leadId) => {
                const current = stateRef.current;
                if (current.route !== 'witness' || current.witness !== state.witness || !canStartAsync(current) ||
                    !getWitnessReferrals(current.notebook, current.witness).some(referral => referral.leadId === leadId)) return;
                navigate('leads', true, `lead-${leadId}`);
              }}
              onSelectWitness={(id: WitnessId) => {
                dispatchCue({ type: 'SELECT_WITNESS', witnessId: id });
              }}
              onPrepareQuestion={(question, cardIds) => {
                if (!dispatchCue({
                  type: 'PREPARE_INTERVIEW_DRAFT',
                  witnessId: state.witness,
                  question,
                  cardIds,
                })) return;
                requestAnimationFrame(() => {
                  const current = stateRef.current;
                  if (current.route === 'witness' && current.witness === state.witness && current.mode === 'ask' &&
                      !isCaseClosed(current)) document.getElementById('question')?.focus();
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
              onRetry={() => needsModel ? openModel?.() : void operations.execute({ kind: 'retry' })}
            />
          )}
          {showGame && state.route === 'compare' && (
            <CompareView
              closed={closed}
              notebook={state.notebook}
              witness={state.witness}
              busy={busy}
              onRequestRewind={requestRewind}
              onSelectWitness={(id: WitnessId) => dispatchCue({ type: 'SELECT_WITNESS', witnessId: id })}
              onPrepareSameQuestion={canStartAsync(state) ? (expected) => {
                if (dispatchCue({ type: 'PREPARE_PASS_QUESTION', witnessId: state.witness, expected })) focusPreparedDraft();
              } : undefined}
              onOpenBoard={() => navigate('board', true)}
            />
          )}
          {showGame && state.route === 'timeline' && <TimelineView closed={closed} notebook={state.notebook} onOpenLeads={() => navigate('leads', true)} onOpenEvidence={(cardId) => {
            dispatchCue({ type: 'SELECT_CARD', cardId });
            navigate('evidence', true);
          }} />}
          {showGame && state.route === 'report' && (
            <ReportView
              notebook={state.notebookRefreshRequired ? null : state.notebook}
              selectedFindings={state.selectedFindings}
              archivedReport={state.archivedReport}
              draftReport={state.draftReport}
              onToggleFinding={(findingId) => dispatchCue({ type: 'TOGGLE_FINDING', findingId })}
              onOpenEvidence={(cardId) => {
                if (stateRef.current.notebookRefreshRequired || !isShareableExhibit(stateRef.current.notebook, cardId)) return;
                dispatchCue({ type: 'SELECT_CARD', cardId });
                navigate('evidence', true);
              }}
              onStartNewCase={requestNewCase}
              newCaseDisabled={!canStartNewCase(state)}
            />
          )}
          {showGame && state.route === 'cast' && (
            <CastView
              closed={closed}
              selectedCast={state.selectedCast}
              renderMode={state.renderMode}
              notebook={state.notebook}
              onEnable3D={() => {
                playSound('tab');
                setRenderMode('3d');
              }}
              onOpenWitness={(id: WitnessId) => {
                if (!stateRef.current.notebook?.witnesses.find((witness) => witness.id === id)?.available) return;
                dispatch({ type: 'SELECT_WITNESS', witnessId: id });
                navigate('witness', true);
              }}
              onOpenExhibit={(id: string) => {
                if (!stateRef.current.notebook?.cards.some((card) => card.id === id)) return;
                dispatch({ type: 'SELECT_CARD', cardId: id });
                navigate('evidence', true);
              }}
              onSelectCast={(castId) => {
                dispatchCue({ type: 'SELECT_CAST', castId });
              }}
            />
          )}
        </Workbench>

        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {state.announcement}
        </div>

        {local && (
          <BrowserModelDialog open={modelOpen} onOpenChange={setModelOpen} status={modelStatus}
            load={local.load} stop={() => local.stop()} busy={interviewBusy} />
        )}
        <ConfirmDialog
          modal={state.confirmModal}
          onCancel={() => dispatch({ type: 'CANCEL_CONFIRM' })}
          onConfirm={handleConfirm}
        />
      </div>

      <StartupOverlay
        open={overlayOpen}
        engineLifecycle={startup.engineLifecycle}
        stagePrefetch={startup.stagePrefetch}
        minicoStatus={startup.minicoStatus}
        hasLocalMinico={startup.hasLocalMinico}
        overallPercent={startup.overallPercent}
        currentActivity={startup.currentActivity}
        allReady={startup.allReady}
        canEnter={startup.canEnter}
        trackingConsent={trackingConsent}
        onSetTrackingConsent={handleTrackingConsent}
        onEnter={handleEnterGame}
      />

    </TooltipProvider>
  );
}
