import type {
  AsyncStatus,
  BoardPlacements,
  CastId,
  CharacterMood,
  ConfirmModalState,
  EngineLifecycle,
  HoverTooltipState,
  InterviewCommand,
  InterviewMode,
  LeadDiscovery,
  ModelHealthState,
  NavRoute,
  Notebook,
  PanelLayout,
  PendingInterview,
  ReadingLayout,
  ReferralPassCue,
  RenderMode,
  Report,
  SlotId,
  Stance,
  ToastState,
  WitnessId,
} from '@/types/game';
import { CHECKING_SAVE, type CaseSaveStatus, type SaveLocation } from '@/lib/case-journal';
import { isCustodyReplyReady } from '@/lib/investigation-guidance';
import { getExhibitPairAction, type ExhibitPairAction } from '@/lib/evidence-comparison';
import { getReferralPassCue } from '@/lib/witness-referrals';
import { repeatablePassQuestions, type PassQuestionDraft } from '@/lib/pass-comparison';
import { isShareableExhibit, shareableExhibitIds } from '@/lib/evidence-access';
import { ALL_SLOT_IDS, asArray, isNavRoute, MAX_QUESTION_BYTES, questionByteLength } from '@/lib/constants';

/** UI state transitions. Engine operations enter through START_OPERATION and complete only with the matching ID. */
export type OperationRequest =
  | { kind: 'search'; leadId: string }
  | { kind: 'save-sketch' }
  | { kind: 'preview' }
  | { kind: 'refresh' }
  | { kind: 'interview'; command: InterviewCommand }
  | { kind: 'retry' }
  | { kind: 'confirm' };

export interface ReportDraft {
  findings: readonly string[];
  report: Report;
}

export interface GameMachineState {
  engineLifecycle: EngineLifecycle;
  saveStatus: CaseSaveStatus;
  fatalError: string | null;
  asyncStatus: AsyncStatus;
  activeOperationId: number | null;
  notebookRefreshRequired: boolean;
  confirmModal: ConfirmModalState | null;
  modelHealth: ModelHealthState;
  modelHealthRevision: number;
  modelMessage: string;
  renderMode: RenderMode;
  renderReason: string;
  panelLayout: PanelLayout;
  readingLayout: ReadingLayout;
  route: NavRoute;
  introStep: 0 | 1 | 2 | null;
  witness: WitnessId;
  mode: InterviewMode;
  stance: Stance;
  confrontSlot: SlotId;
  pinned: string[];
  pinOpen: boolean;
  draftBoard: BoardPlacements;
  boardView: 'account' | 'sketch';
  selectedCard: string;
  lastDiscovery: LeadDiscovery | null;
  selectedCast: CastId;
  selectedFindings: string[];
  question: string;
  questionRevision: number;
  lastInterview: PendingInterview | null;
  toast: ToastState | null;
  hoverTooltip: HoverTooltipState | null;
  progressMessage: string;
  muted: boolean;
  announcement: string;
  notebook: Notebook | null;
  archivedReport: Report | null;
  draftReport: ReportDraft | null;
  scrollResetToken: number;
}

export type GameEvent =
  | { type: 'ENGINE_READY'; notebook: Notebook; restored?: boolean; hadProgress?: boolean; location?: SaveLocation | null; saveStatus?: CaseSaveStatus }
  | { type: 'SET_SAVE_STATUS'; status: CaseSaveStatus }
  | { type: 'ENGINE_FAILED'; error: string }
  | { type: 'SET_MODEL_HEALTH'; health: ModelHealthState; message: string }
  | { type: 'SET_RENDER_MODE'; mode: RenderMode; reason?: string }
  | { type: 'SET_PANEL_LAYOUT'; layout: PanelLayout }
  | { type: 'TOGGLE_SHEET_EXPANDED' }
  | { type: 'NAVIGATE'; route: NavRoute; resetScroll?: boolean }
  | { type: 'INTRO_NEXT' }
  | { type: 'INTRO_SKIP' }
  | { type: 'ESCAPE_PRESSED' }
  | { type: 'SELECT_CARD'; cardId: string }
  | { type: 'DISMISS_DISCOVERY' }
  | { type: 'REVIEW_REFERRAL_PASS'; discovery: LeadDiscovery; expected: ReferralPassCue }
  | { type: 'PIN_CARDS'; cardIds: string[] }
  | { type: 'CLEAR_PINS'; witnessId: WitnessId; expectedIds: readonly string[] }
  | { type: 'SELECT_CAST'; castId: CastId }
  | { type: 'SELECT_WITNESS'; witnessId: WitnessId }
  | { type: 'SET_MODE'; mode: InterviewMode }
  | { type: 'SET_STANCE'; stance: Stance }
  | { type: 'SET_CONFRONT_SLOT'; slot: SlotId }
  | { type: 'SET_QUESTION'; question: string }
  | { type: 'PREPARE_INTERVIEW_DRAFT'; witnessId: WitnessId; question: string; cardIds: readonly string[] }
  | { type: 'PREPARE_PASS_QUESTION'; witnessId: WitnessId; expected: PassQuestionDraft }
  | { type: 'PREPARE_EXHIBIT_PAIR'; firstId: string; secondId: string; expected: Pick<ExhibitPairAction, 'kind' | 'witnessId' | 'mode'> }
  | { type: 'PREPARE_SINGLE_EXHIBIT'; cardId: string; witnessId: WitnessId }
  | { type: 'SET_PIN_OPEN'; open: boolean }
  | { type: 'TOGGLE_PIN'; cardId: string }
  | { type: 'UNPIN'; cardId: string }
  | { type: 'SET_DRAFT_SLOT'; slot: SlotId; value: string }
  | { type: 'SET_BOARD_VIEW'; view: 'account' | 'sketch' }
  | { type: 'TOGGLE_FINDING'; findingId: string }
  | { type: 'START_OPERATION'; id: number; request: OperationRequest }
  | { type: 'REQUEST_CONFIRM'; modal: ConfirmModalState }
  | { type: 'CANCEL_CONFIRM' }
  | {
      type: 'OP_SUCCEEDED';
      id: number;
      notebook: Notebook;
      toast?: ToastState | null;
      selectedCard?: string;
      discovery?: LeadDiscovery | null;
      archivedReport?: Report;
      draftReport?: ReportDraft;
      clearQuestionRevision?: number;
    }
  | { type: 'OP_FAILED'; id: number; error: string; retryableInterview?: boolean; modelOffline?: boolean; notebookRefreshRequired?: boolean; interviewRecorded?: boolean; archivedReport?: Report }
  | { type: 'OP_CANCELLED'; id: number }
  | { type: 'DISMISS_TOAST' }
  | { type: 'SET_TOAST'; toast: ToastState }
  | { type: 'SET_HOVER'; tooltip: HoverTooltipState | null }
  | { type: 'SET_PROGRESS'; message: string }
  | { type: 'SET_MUTED'; muted: boolean };

export function createInitialState(muted = false, renderMode: RenderMode = 'static', readingLayout: ReadingLayout = 'open'): GameMachineState {
  return {
    engineLifecycle: 'booting',
    saveStatus: CHECKING_SAVE,
    fatalError: null,
    asyncStatus: 'idle',
    activeOperationId: null,
    notebookRefreshRequired: false,
    confirmModal: null,
    modelHealth: 'checking',
    modelHealthRevision: 0,
    modelMessage: 'Checking Minico',
    renderMode,
    renderReason: '',
    panelLayout: readingLayout,
    readingLayout,
    route: 'establishing',
    introStep: 0,
    witness: 'arthur',
    mode: 'ask',
    stance: 'press',
    confrontSlot: '1844-operator',
    pinned: [],
    pinOpen: false,
    draftBoard: {},
    boardView: 'account',
    selectedCard: 'accession',
    lastDiscovery: null,
    selectedCast: 'arthur',
    selectedFindings: [],
    question: '',
    questionRevision: 0,
    lastInterview: null,
    toast: null,
    hoverTooltip: null,
    progressMessage: '',
    muted,
    announcement: '',
    notebook: null,
    archivedReport: null,
    draftReport: null,
    scrollResetToken: 0,
  };
}

function clampModeForWitness(notebook: Notebook | null, witnessId: WitnessId, current: InterviewMode): InterviewMode {
  const info = notebook?.witnesses.find((w) => w.id === witnessId);
  const allowed = info?.modes.length ? info.modes : (['ask', 'question'] as InterviewMode[]);
  return allowed.includes(current) ? current : allowed[0];
}

export function isCaseClosed(state: GameMachineState): boolean {
  return state.archivedReport?.filed === true || state.notebook?.filed === true;
}

export function canStartAsync(state: GameMachineState): boolean {
  return !isCaseClosed(state) && state.saveStatus.kind !== 'blocked' && state.engineLifecycle === 'ready' && state.asyncStatus === 'idle' && state.confirmModal === null && !state.notebookRefreshRequired;
}

export function canStartNewCase(state: GameMachineState): boolean {
  return state.saveStatus.kind !== 'conflict' && state.engineLifecycle === 'ready' && state.asyncStatus === 'idle' &&
    state.confirmModal === null && !state.notebookRefreshRequired;
}

export function canReloadSavedCase(state: GameMachineState): boolean {
  return state.saveStatus.kind === 'conflict' && state.engineLifecycle === 'ready' &&
    state.asyncStatus === 'idle' && state.confirmModal === null && !state.notebookRefreshRequired;
}

export const SAVE_RETRY_FAILED_MESSAGE = 'Save is still unavailable. Keep this tab open and retry.';

export function canRetryCaseSave(state: GameMachineState): boolean {
  return state.saveStatus.kind === 'unavailable' && state.saveStatus.retryable === true && state.engineLifecycle === 'ready' &&
    state.asyncStatus === 'idle' && state.confirmModal === null;
}

export function canRefreshNotebook(state: GameMachineState): boolean {
  return state.engineLifecycle === 'ready' && state.asyncStatus === 'idle' && state.notebookRefreshRequired;
}

export function isCurrentWitnessInterviewing(state: GameMachineState): boolean {
  return state.asyncStatus === 'interviewing' && state.lastInterview?.command.id === state.witness;
}

export function canExecuteInterview(state: GameMachineState, command: InterviewCommand): boolean {
  if (isCaseClosed(state) || !command.show.every(id => isShareableExhibit(state.notebook, id))) return false;
  if (command.mode === 'reply' && !isCustodyReplyReady(state.notebook, command.id, command.show)) return false;
  const witness = state.notebook?.witnesses.find((w) => w.id === command.id);
  if (!witness?.available || !witness.modes.includes(command.mode)) return false;
  return command.mode !== 'ask' || Boolean(command.question.trim()) && questionByteLength(command.question) <= MAX_QUESTION_BYTES;
}

function prepareInterviewDraft(state: GameMachineState, command: InterviewCommand): GameMachineState {
  if (!canStartAsync(state) || !canExecuteInterview(state, command)) return state;
  return {
    ...state,
    mode: command.mode,
    witness: command.id,
    question: command.question,
    questionRevision: state.questionRevision + 1,
    pinned: shareableExhibitIds(state.notebook, command.show),
    pinOpen: false,
    lastInterview: null,
    toast: null,
    announcement: command.mode === 'ask'
      ? 'Question prepared. Review or edit the draft before sending.'
      : 'Interview prepared. Review the exhibits before sending.',
  };
}

function prepareEvidenceInterviewDraft(state: GameMachineState, selectedId: string, command: InterviewCommand): GameMachineState {
  const selected = state.notebook?.cards.find(card => card.id === state.selectedCard) ?? state.notebook?.cards[0];
  if (state.route !== 'evidence' || selected?.id !== selectedId) return state;
  const next = prepareInterviewDraft(state, command);
  if (next === state) return state;
  return { ...next, route: 'witness', introStep: null, scrollResetToken: state.scrollResetToken + 1 };
}

export function canSendInterview(state: GameMachineState): boolean {
  if (!canStartAsync(state) || !state.pinned.every(id => isShareableExhibit(state.notebook, id))) return false;
  if (state.mode === 'reply' && !isCustodyReplyReady(state.notebook, state.witness, state.pinned)) return false;
  const witness = state.notebook?.witnesses.find(w => w.id === state.witness);
  // Keep the send control available for nonblank oversized input so the UI can explain the limit.
  return Boolean(witness?.available && witness.modes.includes(state.mode) &&
    (state.mode !== 'ask' || state.question.trim()));
}

export function canRetryInterview(state: GameMachineState): boolean {
  const pending = state.lastInterview;
  return canStartAsync(state) && pending?.status === 'failed' && !pending.retried &&
    pending.command.id === state.witness && canExecuteInterview(state, pending.command);
}

function validFilingSelection(notebook: Notebook | null, findings: readonly string[]): boolean {
  return findings.length > 0 && findings.every((id) =>
    notebook?.findings.some((finding) => finding.id === id && finding.available && !finding.blocked),
  );
}

export function canFileReport(state: GameMachineState): boolean {
  return canStartAsync(state) && validFilingSelection(state.notebook, state.selectedFindings);
}

export function selectActiveMood(state: GameMachineState): CharacterMood {
  const seated = selectSeatedWitness(state);
  if (!state.notebook) return 'neutral';
  const last = asArray(state.notebook.transcript[seated]).at(-1);
  if (
    last?.option &&
    /admit|sign|trace|ask-apprentice|request-privacy|point-to-runner/.test(last.option)
  ) {
    return 'concession';
  }
  if (state.stance === 'reassure' || state.stance === 'cite-policy') return 'polite';
  return 'guarded';
}

export function selectSeatedWitness(state: GameMachineState): WitnessId {
  const juneOpen = state.notebook?.witnesses.find((w) => w.id === 'june')?.available;
  return state.witness === 'june' && !juneOpen ? 'arthur' : state.witness;
}

export function selectDraftPlacements(state: GameMachineState): Record<SlotId, string> {
  const out = {} as Record<SlotId, string>;
  for (const slotId of ALL_SLOT_IDS) {
    out[slotId] = state.draftBoard[slotId] ?? 'unknown';
  }
  return out;
}

export function selectModelDisplay(state: GameMachineState): { health: ModelHealthState; message: string } {
  if (state.asyncStatus === 'interviewing') {
    return { health: 'busy', message: 'Thinking…' };
  }
  return { health: state.modelHealth, message: state.modelMessage };
}

const closedDraftEvents = new Set<GameEvent['type']>([
  'PIN_CARDS', 'CLEAR_PINS', 'SET_MODE', 'SET_STANCE', 'SET_CONFRONT_SLOT', 'SET_QUESTION', 'PREPARE_INTERVIEW_DRAFT', 'PREPARE_PASS_QUESTION', 'PREPARE_EXHIBIT_PAIR', 'PREPARE_SINGLE_EXHIBIT',
  'SET_PIN_OPEN', 'TOGGLE_PIN', 'UNPIN', 'SET_DRAFT_SLOT', 'TOGGLE_FINDING',
]);

function closeCaseView(state: GameMachineState, report: Report | null) {
  return {
    route: 'report' as const,
    panelLayout: state.panelLayout === 'collapsed' ? state.readingLayout : state.panelLayout,
    introStep: null,
    pinOpen: false,
    pinned: [],
    draftBoard: {},
    selectedFindings: [],
    question: '',
    questionRevision: state.questionRevision + 1,
    lastInterview: null,
    lastDiscovery: null,
    archivedReport: report,
    draftReport: null,
    scrollResetToken: state.scrollResetToken + 1,
  };
}

export function gameReducer(state: GameMachineState, event: GameEvent): GameMachineState {
  if (isCaseClosed(state) && closedDraftEvents.has(event.type)) return state;
  switch (event.type) {
    case 'ENGINE_READY': {
      const location = event.restored ? event.location : null;
      const requestedWitness = location?.witness ?? state.witness;
      const witness = event.notebook.witnesses.some(entry => entry.id === requestedWitness && entry.available)
        ? requestedWitness : 'arthur';
      const selectedCard = location && event.notebook.cards.some(card => card.id === location.selectedCard)
        ? location.selectedCard : event.notebook.cards.some(card => card.id === state.selectedCard)
          ? state.selectedCard : event.notebook.cards[0]?.id ?? 'accession';
      return {
        ...state,
        engineLifecycle: 'ready',
        saveStatus: event.saveStatus ?? state.saveStatus,
        fatalError: null,
        asyncStatus: 'idle',
        activeOperationId: null,
        notebook: event.notebook,
        draftBoard: { ...event.notebook.investigatorSketch },
        draftReport: null,
        witness,
        selectedCard,
        selectedCast: location?.selectedCast ?? state.selectedCast,
        route: location?.route ?? state.route,
        introStep: event.hadProgress ? null : location ? location.introStep : state.introStep,
        pinned: shareableExhibitIds(event.notebook, state.pinned),
        mode: clampModeForWitness(event.notebook, witness, state.mode),
        ...(event.restored && event.hadProgress ? { announcement: 'Saved investigation resumed.' } : {}),
        ...(event.notebook.filed ? closeCaseView(state, event.notebook.report?.filed ? event.notebook.report : null) : {}),
      };
    }

    case 'SET_SAVE_STATUS': {
      if (state.saveStatus.kind === event.status.kind && state.saveStatus.message === event.status.message &&
          state.saveStatus.retryable === event.status.retryable) return state;
      return { ...state, saveStatus: event.status,
        ...(!event.status.retryable && state.toast?.type === 'error' && state.toast.text === SAVE_RETRY_FAILED_MESSAGE ? { toast: null } : {}),
        ...(state.saveStatus.kind === 'unavailable' && event.status.kind === 'saved' ? { announcement: 'Saved locally.' } : {}),
      };
    }

    case 'ENGINE_FAILED': {
      return {
        ...state,
        engineLifecycle: 'fatal_error',
        fatalError: event.error,
        asyncStatus: 'idle',
        activeOperationId: null,
        toast: { type: 'error', text: `Engine error: ${event.error}` },
        announcement: event.error,
      };
    }

    case 'SET_MODEL_HEALTH': {
      return {
        ...state,
        modelHealth: event.health,
        modelHealthRevision: state.modelHealthRevision + 1,
        modelMessage: event.message,
      };
    }

    case 'SET_RENDER_MODE': {
      return {
        ...state,
        renderMode: event.mode,
        renderReason: event.reason ?? '',
        hoverTooltip: event.mode === 'static' ? null : state.hoverTooltip,
        announcement: event.reason ?? state.announcement,
      };
    }

    case 'SET_PANEL_LAYOUT': {
      return { ...state, panelLayout: event.layout, readingLayout: event.layout === 'collapsed' ? state.readingLayout : event.layout };
    }

    case 'TOGGLE_SHEET_EXPANDED': {
      const layout: ReadingLayout = state.readingLayout === 'sheet_expanded' ? 'open' : 'sheet_expanded';
      return { ...state, panelLayout: layout, readingLayout: layout };
    }

    case 'NAVIGATE': {
      if (!isNavRoute(event.route)) return state;
      return {
        ...state,
        route: event.route,
        panelLayout: event.resetScroll && state.panelLayout === 'collapsed' ? state.readingLayout : state.panelLayout,
        introStep: event.route === 'establishing' ? state.introStep : null,
        pinOpen: false,
        toast: null,
        scrollResetToken: event.resetScroll ? state.scrollResetToken + 1 : state.scrollResetToken,
      };
    }

    case 'INTRO_NEXT': {
      if (state.introStep === null) return state;
      return {
        ...state,
        introStep: state.introStep < 2 ? ((state.introStep + 1) as 1 | 2) : null,
        scrollResetToken: state.scrollResetToken + 1,
      };
    }

    case 'INTRO_SKIP': {
      if (state.introStep === null) return state;
      return {
        ...state,
        introStep: null,
        scrollResetToken: state.scrollResetToken + 1,
      };
    }

    case 'ESCAPE_PRESSED': {
      if (state.confirmModal !== null) return state;
      if (state.pinOpen) {
        return { ...state, pinOpen: false };
      }
      if (state.introStep !== null) {
        return { ...state, introStep: null, scrollResetToken: state.scrollResetToken + 1 };
      }
      if (state.route === 'establishing') return state;
      return {
        ...state,
        route: 'establishing',
        pinOpen: false,
        toast: null,
        scrollResetToken: state.scrollResetToken + 1,
      };
    }

    case 'SELECT_CARD': {
      return { ...state, selectedCard: event.cardId };
    }

    case 'DISMISS_DISCOVERY': {
      return { ...state, lastDiscovery: null };
    }

    case 'REVIEW_REFERRAL_PASS': {
      if (state.route !== 'leads' || state.lastDiscovery !== event.discovery || !canStartAsync(state)) return state;
      const cue = getReferralPassCue(state.notebook, state.lastDiscovery);
      if (!cue || cue.witnessId !== event.expected.witnessId || cue.turnIndex !== event.expected.turnIndex) return state;
      const selected = gameReducer(state, { type: 'SELECT_WITNESS', witnessId: cue.witnessId });
      return selected === state ? state : gameReducer(selected, { type: 'NAVIGATE', route: 'compare', resetScroll: true });
    }

    case 'PIN_CARDS': {
      const next = shareableExhibitIds(state.notebook, [...state.pinned, ...event.cardIds]);
      if (next.length === state.pinned.length && next.every((id, index) => id === state.pinned[index])) return state;
      return { ...state, pinned: next };
    }

    case 'SELECT_CAST': {
      return { ...state, selectedCast: event.castId };
    }

    case 'SELECT_WITNESS': {
      const target = state.notebook?.witnesses.find((w) => w.id === event.witnessId);
      if (state.notebook && !target?.available) return state;
      return {
        ...state,
        witness: event.witnessId,
        mode: clampModeForWitness(state.notebook, event.witnessId, state.mode),
        pinOpen: false,
        toast: null,
      };
    }

    case 'SET_MODE': {
      const allowed = state.notebook?.witnesses.find((w) => w.id === state.witness)?.modes;
      if (allowed && !allowed.includes(event.mode)) return state;
      return { ...state, mode: event.mode };
    }

    case 'SET_STANCE': {
      return { ...state, stance: event.stance };
    }

    case 'SET_CONFRONT_SLOT': {
      return { ...state, confrontSlot: event.slot };
    }

    case 'PREPARE_INTERVIEW_DRAFT': {
      const command: InterviewCommand = {
        mode: 'ask',
        id: event.witnessId,
        question: event.question,
        stance: state.stance,
        show: [...event.cardIds],
        slot: '',
      };
      if (state.route !== 'witness' || state.witness !== event.witnessId) return state;
      return prepareInterviewDraft(state, command);
    }

    case 'PREPARE_PASS_QUESTION': {
      if (state.route !== 'compare' || state.witness !== event.witnessId || !canStartAsync(state)) return state;
      const draft = repeatablePassQuestions(state.notebook, state.witness).get(event.expected.position);
      if (!draft || draft.question !== event.expected.question) return state;
      const next = prepareInterviewDraft(state, {
        mode: 'ask', id: state.witness, stance: state.stance, show: [], slot: '', question: draft.question,
      });
      if (next === state) return state;
      return gameReducer(next, { type: 'NAVIGATE', route: 'witness', resetScroll: true });
    }

    case 'PREPARE_EXHIBIT_PAIR': {
      const action = getExhibitPairAction(state.notebook, event.firstId, event.secondId, state.witness);
      if (!action || action.kind !== event.expected.kind || action.witnessId !== event.expected.witnessId ||
          action.mode !== event.expected.mode) return state;
      return prepareEvidenceInterviewDraft(state, event.firstId, {
        mode: action.mode, id: action.witnessId, stance: state.stance, show: action.cardIds, slot: '', question: action.question,
      });
    }

    case 'PREPARE_SINGLE_EXHIBIT': {
      if (state.witness !== event.witnessId) return state;
      return prepareEvidenceInterviewDraft(state, event.cardId, {
        mode: 'ask', id: event.witnessId, stance: state.stance, show: [event.cardId], slot: '',
        question: 'What can you tell me about this exhibit?',
      });
    }

    case 'SET_QUESTION': {
      if (event.question === state.question) return state;
      return { ...state, question: event.question, questionRevision: state.questionRevision + 1 };
    }

    case 'SET_PIN_OPEN': {
      return { ...state, pinOpen: event.open };
    }

    case 'TOGGLE_PIN': {
      const exists = state.pinned.includes(event.cardId);
      if (!exists && !isShareableExhibit(state.notebook, event.cardId)) return state;
      return {
        ...state,
        pinned: exists
          ? state.pinned.filter((id) => id !== event.cardId)
          : [...state.pinned, event.cardId],
      };
    }

    case 'UNPIN': {
      return { ...state, pinned: state.pinned.filter((id) => id !== event.cardId) };
    }

    case 'CLEAR_PINS': {
      if (state.route !== 'witness' || state.witness !== event.witnessId || !canStartAsync(state) ||
          !state.pinned.length || state.pinned.length !== event.expectedIds.length ||
          state.pinned.some((id, index) => id !== event.expectedIds[index])) return state;
      return { ...state, pinned: [], announcement: 'Attachments cleared. Your question and collected evidence are unchanged.' };
    }

    case 'SET_BOARD_VIEW':
      return state.boardView === event.view ? state : { ...state, boardView: event.view };

    case 'SET_DRAFT_SLOT': {
      return {
        ...state,
        draftBoard: { ...state.draftBoard, [event.slot]: event.value },
      };
    }

    case 'TOGGLE_FINDING': {
      const finding = state.notebook?.findings.find((f) => f.id === event.findingId);
      if (!finding?.available || finding.blocked) return state;
      const exists = state.selectedFindings.includes(event.findingId);
      return {
        ...state,
        draftReport: null,
        selectedFindings: exists
          ? state.selectedFindings.filter((id) => id !== event.findingId)
          : [...state.selectedFindings, event.findingId],
      };
    }

    case 'START_OPERATION': {
      const request = event.request;
      if (request.kind === 'confirm') {
        if (isCaseClosed(state) || state.engineLifecycle !== 'ready' || state.asyncStatus !== 'confirming' || !state.confirmModal || (state.confirmModal.kind === 'new-case' || state.confirmModal.kind === 'reload-case')) return state;
        return {
          ...state,
          activeOperationId: event.id,
          asyncStatus: state.confirmModal.kind === 'file' ? 'filing' : 'reconstructing',
          confirmModal: null,
          toast: null,
        };
      }
      if (request.kind === 'refresh') {
        if (!canRefreshNotebook(state)) return state;
        return { ...state, activeOperationId: event.id, asyncStatus: 'searching', toast: null };
      }
      if (!canStartAsync(state)) return state;
      if (request.kind === 'preview' && !validFilingSelection(state.notebook, state.selectedFindings)) return state;
      if (request.kind === 'interview' || request.kind === 'retry') {
        const command = request.kind === 'retry' ? state.lastInterview?.command : request.command;
        if (!command || !canExecuteInterview(state, command)) return state;
        if (request.kind === 'retry' && !canRetryInterview(state)) return state;
        return {
          ...state,
          activeOperationId: event.id,
          asyncStatus: 'interviewing',
          pinOpen: false,
          toast: null,
          lastInterview: { command, retried: request.kind === 'retry', status: 'running' },
        };
      }
      return {
        ...state,
        activeOperationId: event.id,
        asyncStatus: request.kind === 'save-sketch' ? 'reconstructing' : 'searching',
        toast: null,
      };
    }

    case 'REQUEST_CONFIRM': {
      if (event.modal.kind === 'new-case') {
        if (!canStartNewCase(state)) return state;
      } else if (event.modal.kind === 'reload-case') {
        if (!canReloadSavedCase(state)) return state;
      } else {
        if (!canStartAsync(state)) return state;
        if (event.modal.kind === 'file' && !validFilingSelection(state.notebook, event.modal.findings)) return state;
      }
      return {
        ...state,
        asyncStatus: 'confirming',
        confirmModal: event.modal,
      };
    }

    case 'CANCEL_CONFIRM': {
      if (state.asyncStatus !== 'confirming' || state.confirmModal === null) return state;
      return {
        ...state,
        asyncStatus: 'idle',
        confirmModal: null,
      };
    }

    case 'OP_SUCCEEDED': {
      if (state.activeOperationId !== event.id) return state;
      const validFindingIds = new Set(
        event.notebook.findings.filter((f) => f.available && !f.blocked).map((f) => f.id),
      );
      const clearQuestion = event.clearQuestionRevision === state.questionRevision;
      const archive = state.archivedReport?.filed ? state.archivedReport : event.archivedReport?.filed ? event.archivedReport : event.notebook.filed && event.notebook.report?.filed ? event.notebook.report : null;
      const notebook = archive ? { ...event.notebook, filed: true, report: archive } : event.notebook;
      const newlyFiled = Boolean(event.archivedReport?.filed || notebook.filed && !isCaseClosed(state));
      const draftReport = event.draftReport && !event.draftReport.report.filed && !archive && event.draftReport.findings.length === state.selectedFindings.length &&
        event.draftReport.findings.every(id => state.selectedFindings.includes(id) && validFindingIds.has(id)) ? event.draftReport : null;
      const announcement = event.toast?.text ?? (state.asyncStatus === 'interviewing' ? 'Witness response recorded.'
        : state.notebookRefreshRequired ? 'Notebook refreshed.'
        : event.discovery?.cards.length ? 'New evidence collected.'
        : draftReport ? 'Draft preview ready.' : '');
      return {
        ...state,
        asyncStatus: 'idle',
        activeOperationId: null,
        notebookRefreshRequired: false,
        notebook,
        pinned: shareableExhibitIds(notebook, state.pinned),
        archivedReport: archive,
        draftReport,
        boardView: !state.notebook?.hasReconstruction && notebook.hasReconstruction ? 'account' : state.boardView,
        lastInterview: state.asyncStatus === 'interviewing' ? null : state.lastInterview,
        mode: clampModeForWitness(event.notebook, state.witness, state.mode),
        selectedCard: event.selectedCard ?? state.selectedCard,
        lastDiscovery: event.discovery !== undefined ? event.discovery : state.lastDiscovery,
        selectedFindings: state.selectedFindings.filter((id) => validFindingIds.has(id)),
        question: clearQuestion ? '' : state.question,
        questionRevision: clearQuestion ? state.questionRevision + 1 : state.questionRevision,
        toast: event.toast !== undefined ? event.toast : state.toast,
        announcement,
        modelHealth: state.asyncStatus === 'interviewing' ? 'online' : state.modelHealth,
        modelHealthRevision: state.modelHealthRevision + Number(state.asyncStatus === 'interviewing'),
        modelMessage: state.asyncStatus === 'interviewing' ? 'Minico ready' : state.modelMessage,
        ...(newlyFiled ? closeCaseView(state, archive) : {}),
      };
    }

    case 'OP_FAILED': {
      if (state.activeOperationId !== event.id) return state;
      const lastInterview = state.asyncStatus !== 'interviewing'
        ? state.lastInterview
        : event.retryableInterview && state.lastInterview
          ? { ...state.lastInterview, status: 'failed' as const }
          : null;
      const archive = state.archivedReport?.filed ? state.archivedReport : event.archivedReport?.filed ? event.archivedReport : null;
      const newlyFiled = Boolean(event.archivedReport?.filed && !isCaseClosed(state));
      return {
        ...state,
        asyncStatus: 'idle',
        activeOperationId: null,
        notebookRefreshRequired: state.notebookRefreshRequired || Boolean(event.notebookRefreshRequired),
        draftReport: event.notebookRefreshRequired ? null : state.draftReport,
        lastInterview,
        toast: { type: 'error', text: event.error },
        announcement: event.error,
        modelHealth: event.interviewRecorded ? 'online' : event.modelOffline ? 'offline' : state.modelHealth,
        modelHealthRevision: state.modelHealthRevision + Number(state.asyncStatus === 'interviewing'),
        modelMessage: event.interviewRecorded ? 'Minico ready' : event.modelOffline ? 'Minico offline' : state.modelMessage,
        ...(newlyFiled ? {
          ...closeCaseView(state, archive),
          notebook: state.notebook && archive ? { ...state.notebook, filed: true, report: archive } : state.notebook,
        } : {}),
      };
    }

    case 'OP_CANCELLED': {
      if (state.activeOperationId !== event.id || state.asyncStatus !== 'interviewing' || state.lastInterview?.status !== 'running') return state;
      const message = 'Interview cancelled. No testimony was recorded.';
      return {
        ...state,
        asyncStatus: 'idle',
        activeOperationId: null,
        lastInterview: null,
        toast: { type: 'info', text: message },
        announcement: message,
      };
    }

    case 'DISMISS_TOAST': {
      return { ...state, toast: null };
    }

    case 'SET_TOAST': {
      return { ...state, toast: event.toast, announcement: event.toast.text };
    }

    case 'SET_HOVER': {
      return { ...state, hoverTooltip: event.tooltip };
    }

    case 'SET_PROGRESS': {
      return { ...state, progressMessage: event.message };
    }

    case 'SET_MUTED': {
      return { ...state, muted: event.muted };
    }

    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}
