import type { BloodEngine } from '@/lib/blood-engine';
import { isMinicoConnectivityError } from '@/lib/minico-client';
import { captureReferralPassCue } from '@/lib/witness-referrals';
import type { SoundName } from '@/lib/sound';
import { playCueSafely, type CueSink } from '@/lib/game-audio-feedback';
import type { EngineState, InterviewCommand, Notebook, Report } from '@/types/game';
import { selectDraftPlacements, type GameEvent, type GameMachineState, type OperationRequest } from './game-machine';

type Dispatch = (event: GameEvent) => boolean;
type Success = Omit<Extract<GameEvent, { type: 'OP_SUCCEEDED' }>, 'type' | 'id' | 'notebook'>;
type Completion = (notebook: Notebook) => Success;

interface Dependencies {
  readState: () => GameMachineState;
  dispatch: Dispatch;
  getEngine: () => BloodEngine | null;
  interview: (engine: BloodEngine, command: InterviewCommand, signal: AbortSignal) => Promise<unknown>;
  play: CueSink;
}

interface ActiveOperation {
  id: number;
  abort: AbortController;
  engine: BloodEngine;
  interviewState: EngineState | null;
}

function matchesAskDraft(state: GameMachineState, command: InterviewCommand): boolean {
  return command.mode === 'ask' && state.mode === 'ask' && state.witness === command.id &&
    state.stance === command.stance && state.question.trim() === command.question.trim() &&
    state.pinned.length === command.show.length && state.pinned.every((id, index) => id === command.show[index]);
}

/** One admission and completion boundary for every operation that can change the notebook. */
export function createGameOperations({ readState, dispatch, getEngine, interview, play }: Dependencies) {
  let sequence = 0;
  let active: ActiveOperation | null = null;
  let filedReport: Report | null = null;
  let pendingRefresh: { complete: Completion; sound: SoundName } | null = null;

  function reset() {
    const previous = active;
    active = null;
    previous?.abort.abort();
    filedReport = null;
    pendingRefresh = null;
  }

  function canCancelInterview(id: number): boolean {
    const state = readState();
    return Boolean(active?.id === id && active.interviewState &&
      state.activeOperationId === id && state.asyncStatus === 'interviewing' &&
      getEngine() === active.engine && active.engine.getState() === active.interviewState);
  }

  function cancelInterview(id: number): boolean {
    if (!active || !canCancelInterview(id)) return false;
    const cancelled = active;
    if (!dispatch({ type: 'OP_CANCELLED', id })) return false;
    active = null;
    cancelled.abort.abort();
    return true;
  }

  async function execute(request: OperationRequest): Promise<boolean> {
    const engine = getEngine();
    const before = readState();
    if (!engine || active) return false;
    if (request.kind === 'interview') {
      request = { ...request, command: { ...request.command, show: [...request.command.show] } };
    }
    const id = ++sequence;
    if (!dispatch({ type: 'START_OPERATION', request, id })) return false;

    const abort = new AbortController();
    const isInterview = request.kind === 'interview' || request.kind === 'retry';
    const operation: ActiveOperation = { id, abort, engine, interviewState: isInterview ? engine.getState() : null };
    active = operation;
    const isCurrent = () => active === operation && !abort.signal.aborted && getEngine() === engine;
    let committed = false;
    let complete: Completion = () => ({});
    let sound: SoundName = 'paper';

    const refresh = () => {
      const current = engine.getNotebook(readState().witness, null);
      // Filing closes the case permanently. The validated snapshot is authoritative, even if its first projection failed.
      const archive = readState().archivedReport ?? filedReport;
      return archive?.filed ? { ...current, filed: true, report: archive } : current;
    };

    try {
      // Keep same-event-loop duplicate commands behind admission, including synchronous Blood operations.
      await Promise.resolve();
      if (!isCurrent()) return false;
      switch (request.kind) {
        case 'interview':
        case 'retry': {
          const command = request.kind === 'interview' ? request.command : before.lastInterview!.command;
          const submittedRevision = matchesAskDraft(before, command) ? before.questionRevision : undefined;
          complete = notebook => ({
            clearQuestionRevision: matchesAskDraft(readState(), command) ? submittedRevision : undefined,
            toast: notebook.offered && command.id === 'june'
              ? { type: 'ok', text: 'Confidentiality offer available.' }
              : null,
          });
          sound = command.mode === 'reconstruct' || command.mode === 'confront' ? 'token' : 'reply';
          playCueSafely(play, 'send');
          await interview(engine, command, abort.signal);
          committed = true;
          if (!isCurrent()) return false;
          break;
        }
        case 'search': {
          const { addedIds, firstAddedId } = engine.search(request.leadId);
          committed = true;
          const leadId = request.leadId;
          complete = notebook => {
            const cards = addedIds.flatMap(cardId => notebook.cards.filter(card => card.id === cardId));
            const discovery = cards.length ? { leadId, cards } : null;
            const referralPassCue = discovery && captureReferralPassCue(before.notebook, notebook, discovery);
            return {
              selectedCard: firstAddedId ?? undefined,
              discovery: discovery && referralPassCue ? { ...discovery, referralPassCue } : discovery,
              toast: null,
            };
          };
          sound = addedIds.length > 0 ? 'discover' : 'paper';
          break;
        }
        case 'save-sketch':
          engine.saveSketch({ placements: selectDraftPlacements(before), cards: before.pinned });
          committed = true;
          complete = () => ({ toast: { type: 'ok', text: 'Investigator sketch saved.' } });
          sound = 'token';
          break;
        case 'preview': {
          const findings = [...before.selectedFindings];
          const report = engine.preview(findings);
          complete = () => ({ draftReport: { findings, report } });
          break;
        }
        case 'refresh':
          if (pendingRefresh) {
            complete = pendingRefresh.complete;
            sound = pendingRefresh.sound;
          }
          break;
        case 'confirm': {
          const modal = before.confirmModal!;
          let text: string;
          switch (modal.kind) {
            case 'rewind':
              engine.rewind(modal.witnessId);
              text = 'Second pass started.';
              break;
            case 'accept':
              engine.accept();
              text = 'Confidentiality promise recorded.';
              sound = 'discover';
              break;
            case 'decline':
              engine.decline();
              text = 'Offer declined.';
              break;
            case 'new-case':
            case 'reload-case':
              throw new Error('Starting a new case requires resetting the investigation.');
            case 'file': {
              const filing = engine.file(modal.findings);
              if (filing.report.filed !== true || filing.nextState.filed !== true) {
                throw new Error('The rules engine did not confirm a filed case.');
              }
              filedReport = filing.report;
              text = 'Report filed. Case closed.';
              sound = 'stamp';
              break;
            }
          }
          committed = true;
          const archive = modal.kind === 'file' ? filedReport ?? undefined : undefined;
          complete = () => ({ toast: { type: 'ok', text }, archivedReport: archive });
          break;
        }
      }

      if (!isCurrent()) return false;
      const notebook = refresh();
      const accepted = dispatch({ type: 'OP_SUCCEEDED', id, notebook, ...complete(notebook) });
      if (accepted) {
        pendingRefresh = null;
        playCueSafely(play, sound);
      }
      return accepted;
    } catch (error) {
      if (!isCurrent()) return false;
      // The engine replaces its state only after an accepted mutation, before saving its journal.
      // An adapter failure after that point is a refresh recovery, never a cancel or a retry.
      if (operation.interviewState && engine.getState() !== operation.interviewState) committed = true;
      if (committed) pendingRefresh = { complete, sound };
      const modelOffline = isInterview && !committed && isMinicoConnectivityError(error);
      const message = error instanceof Error ? error.message : String(error);
      const refreshRequired = committed || request.kind === 'refresh';
      const accepted = dispatch({
        type: 'OP_FAILED',
        id,
        error: committed
          ? `${isInterview ? 'Testimony' : 'Your action'} was recorded, but the notebook could not refresh. Refresh the notebook instead of repeating the action.`
          : request.kind === 'refresh'
            ? 'The notebook could not refresh. Your recorded action is preserved. Try refreshing again.'
            : modelOffline
              ? 'Minico is offline. No testimony was recorded. Check Leads to continue the investigation, or retry once when it reconnects.'
              : message,
        retryableInterview: isInterview && !committed,
        interviewRecorded: isInterview && committed,
        notebookRefreshRequired: refreshRequired,
        modelOffline,
        archivedReport: filedReport?.filed ? filedReport : undefined,
      });
      if (accepted) playCueSafely(play, 'error');
      return false;
    } finally {
      if (active === operation) active = null;
    }
  }

  return { execute, reset, canCancelInterview, cancelInterview };
}
