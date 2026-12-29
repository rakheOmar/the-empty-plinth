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
  RenderMode,
  SlotId,
  Stance,
  ToastState,
  WitnessId,
} from '@/types/game';
import { ALL_SLOT_IDS, asArray, isNavRoute } from '@/lib/constants';

/**
 * Explicit Finite State Machine for The Empty Plinth.
 *
 * State transition summary (illegal transitions return state unchanged):
 *
 * | From (engine / async)        | Event                  | Guard                                              | To (engine / async)       |
 * |------------------------------|------------------------|----------------------------------------------------|---------------------------|
 * | booting / *                  | ENGINE_READY           | —                                                  | ready / idle              |
 * | booting / *                  | ENGINE_FAILED          | —                                                  | fatal_error / idle        |
 * | ready / idle                 | START_SEARCH           | —                                                  | ready / searching         |
 * | ready / idle                 | START_RECONSTRUCT      | —                                                  | ready / reconstructing    |
 * | ready / idle                 | START_INTERVIEW        | witness available & (mode!=='ask' \|\| question)   | ready / interviewing      |
 * | ready / idle                 | RETRY_INTERVIEW        | lastInterview !== null && !lastInterview.retried   | ready / interviewing      |
 * | ready / idle                 | REQUEST_CONFIRM        | if kind==='file', findings.length > 0              | ready / confirming        |
 * | ready / confirming           | CANCEL_CONFIRM         | confirmModal !== null                              | ready / idle              |
 * | ready / confirming           | BEGIN_CONFIRM_ACTION   | confirmModal !== null                              | ready / filing (or recon) |
 * | ready / <async op>           | OP_SUCCEEDED           | asyncStatus !== 'idle'                             | ready / idle              |
 * | ready / <async op>           | OP_FAILED              | asyncStatus !== 'idle'                             | ready / idle              |
 * | any                          | NAVIGATE               | valid route                                        | same (closes pin/toast)   |
 * | any                          | ESCAPE_PRESSED         | if modal open: ignore (Radix Dialog handles it)    | closes pin else -> Desk   |
 */

export interface GameMachineState {
  engineLifecycle: EngineLifecycle;
  fatalError: string | null;
  asyncStatus: AsyncStatus;
  confirmModal: ConfirmModalState | null;
  modelHealth: ModelHealthState;
  modelMessage: string;
  renderMode: RenderMode;
  panelLayout: PanelLayout;
  route: NavRoute;
  introStep: 0 | 1 | 2 | null;
  witness: WitnessId;
  mode: InterviewMode;
  stance: Stance;
  confrontSlot: SlotId;
  pinned: string[];
  pinOpen: boolean;
  draftBoard: BoardPlacements;
  selectedCard: string;
  lastDiscovery: LeadDiscovery | null;
  selectedCast: CastId;
  selectedFindings: string[];
  question: string;
  lastInterview: PendingInterview | null;
  toast: ToastState | null;
  hoverTooltip: HoverTooltipState | null;
  progressMessage: string;
  muted: boolean;
  announcement: string;
  notebook: Notebook | null;
  scrollResetToken: number;
}

export type GameEvent =
  | { type: 'ENGINE_READY'; notebook: Notebook }
  | { type: 'ENGINE_FAILED'; error: string }
  | { type: 'SYNC_NOTEBOOK'; notebook: Notebook }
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
  | { type: 'PIN_CARDS'; cardIds: string[] }
  | { type: 'SELECT_CAST'; castId: CastId; openCastView?: boolean }
  | { type: 'SELECT_WITNESS'; witnessId: WitnessId }
  | { type: 'SET_MODE'; mode: InterviewMode }
  | { type: 'SET_STANCE'; stance: Stance }
  | { type: 'SET_CONFRONT_SLOT'; slot: SlotId }
  | { type: 'SET_QUESTION'; question: string }
  | { type: 'SET_PIN_OPEN'; open: boolean }
  | { type: 'TOGGLE_PIN'; cardId: string }
  | { type: 'UNPIN'; cardId: string }
  | { type: 'SET_DRAFT_SLOT'; slot: SlotId; value: string }
  | { type: 'TOGGLE_FINDING'; findingId: string }
  | { type: 'START_SEARCH' }
  | { type: 'START_RECONSTRUCT' }
  | { type: 'START_INTERVIEW'; command: InterviewCommand }
  | { type: 'RETRY_INTERVIEW' }
  | { type: 'REQUEST_CONFIRM'; modal: ConfirmModalState }
  | { type: 'CANCEL_CONFIRM' }
  | { type: 'BEGIN_CONFIRM_ACTION'; status?: Extract<AsyncStatus, 'filing' | 'reconstructing'> }
  | {
      type: 'OP_SUCCEEDED';
      notebook: Notebook;
      toast?: ToastState | null;
      selectedCard?: string;
      discovery?: LeadDiscovery | null;
      clearQuestion?: boolean;
    }
  | { type: 'OP_FAILED'; error: string; modelOffline?: boolean }
  | { type: 'DISMISS_TOAST' }
  | { type: 'SET_TOAST'; toast: ToastState }
  | { type: 'SET_HOVER'; tooltip: HoverTooltipState | null }
  | { type: 'SET_PROGRESS'; message: string }
  | { type: 'SET_MUTED'; muted: boolean }
  | { type: 'ANNOUNCE'; text: string };

export function createInitialState(muted = false, renderMode: RenderMode = 'static'): GameMachineState {
  return {
    engineLifecycle: 'booting',
    fatalError: null,
    asyncStatus: 'idle',
    confirmModal: null,
    modelHealth: 'checking',
    modelMessage: 'Checking Minico',
    renderMode,
    panelLayout: 'open',
    route: 'establishing',
    introStep: 0,
    witness: 'arthur',
    mode: 'ask',
    stance: 'press',
    confrontSlot: '1844-operator',
    pinned: [],
    pinOpen: false,
    draftBoard: {},
    selectedCard: 'accession',
    lastDiscovery: null,
    selectedCast: 'arthur',
    selectedFindings: [],
    question: '',
    lastInterview: null,
    toast: null,
    hoverTooltip: null,
    progressMessage: '',
    muted,
    announcement: '',
    notebook: null,
    scrollResetToken: 0,
  };
}

function clampModeForWitness(notebook: Notebook | null, witnessId: WitnessId, current: InterviewMode): InterviewMode {
  const info = notebook?.witnesses.find((w) => w.id === witnessId);
  const allowed = info?.modes.length ? info.modes : (['ask', 'question'] as InterviewMode[]);
  return allowed.includes(current) ? current : allowed[0];
}

export function canStartAsync(state: GameMachineState): boolean {
  return state.engineLifecycle === 'ready' && state.asyncStatus === 'idle' && state.confirmModal === null;
}

export function canSendInterview(state: GameMachineState): boolean {
  if (!canStartAsync(state)) return false;
  const currentW = state.notebook?.witnesses.find((w) => w.id === state.witness);
  if (!currentW?.available) return false;
  if (state.mode === 'ask' && !state.question.trim()) return false;
  return true;
}

export function canRetryInterview(state: GameMachineState): boolean {
  return (
    canStartAsync(state) &&
    state.lastInterview !== null &&
    !state.lastInterview.retried &&
    state.toast?.type === 'error'
  );
}

export function canFileReport(state: GameMachineState): boolean {
  return canStartAsync(state) && state.selectedFindings.length > 0;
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

export function gameReducer(state: GameMachineState, event: GameEvent): GameMachineState {
  switch (event.type) {
    case 'ENGINE_READY': {
      return {
        ...state,
        engineLifecycle: 'ready',
        fatalError: null,
        asyncStatus: 'idle',
        notebook: event.notebook,
        mode: clampModeForWitness(event.notebook, state.witness, state.mode),
      };
    }

    case 'ENGINE_FAILED': {
      return {
        ...state,
        engineLifecycle: 'fatal_error',
        fatalError: event.error,
        asyncStatus: 'idle',
        toast: { type: 'error', text: `Engine error: ${event.error}` },
        announcement: event.error,
      };
    }

    case 'SYNC_NOTEBOOK': {
      return {
        ...state,
        notebook: event.notebook,
        mode: clampModeForWitness(event.notebook, state.witness, state.mode),
      };
    }

    case 'SET_MODEL_HEALTH': {
      return {
        ...state,
        modelHealth: event.health,
        modelMessage: event.message,
      };
    }

    case 'SET_RENDER_MODE': {
      return {
        ...state,
        renderMode: event.mode,
        hoverTooltip: event.mode === 'static' ? null : state.hoverTooltip,
        announcement: event.reason ?? state.announcement,
      };
    }

    case 'SET_PANEL_LAYOUT': {
      return { ...state, panelLayout: event.layout };
    }

    case 'TOGGLE_SHEET_EXPANDED': {
      return {
        ...state,
        panelLayout: state.panelLayout === 'sheet_expanded' ? 'open' : 'sheet_expanded',
      };
    }

    case 'NAVIGATE': {
      if (!isNavRoute(event.route)) return state;
      return {
        ...state,
        route: event.route,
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

    case 'PIN_CARDS': {
      const next = [...state.pinned];
      for (const id of event.cardIds) {
        if (!next.includes(id)) next.push(id);
      }
      return { ...state, pinned: next };
    }

    case 'SELECT_CAST': {
      return {
        ...state,
        selectedCast: event.castId,
        route: event.openCastView ? 'cast' : state.route,
        pinOpen: event.openCastView ? false : state.pinOpen,
        toast: event.openCastView ? null : state.toast,
        scrollResetToken: event.openCastView ? state.scrollResetToken + 1 : state.scrollResetToken,
      };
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

    case 'SET_QUESTION': {
      return { ...state, question: event.question };
    }

    case 'SET_PIN_OPEN': {
      return { ...state, pinOpen: event.open };
    }

    case 'TOGGLE_PIN': {
      const exists = state.pinned.includes(event.cardId);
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

    case 'SET_DRAFT_SLOT': {
      return {
        ...state,
        draftBoard: { ...state.draftBoard, [event.slot]: event.value },
      };
    }

    case 'TOGGLE_FINDING': {
      const finding = state.notebook?.findings.find((f) => f.id === event.findingId);
      if (finding && !finding.available) return state;
      const exists = state.selectedFindings.includes(event.findingId);
      return {
        ...state,
        selectedFindings: exists
          ? state.selectedFindings.filter((id) => id !== event.findingId)
          : [...state.selectedFindings, event.findingId],
      };
    }

    case 'START_SEARCH': {
      if (!canStartAsync(state)) return state;
      return {
        ...state,
        asyncStatus: 'searching',
        toast: null,
      };
    }

    case 'START_RECONSTRUCT': {
      if (!canStartAsync(state)) return state;
      return {
        ...state,
        asyncStatus: 'reconstructing',
        toast: null,
      };
    }

    case 'START_INTERVIEW': {
      if (!canStartAsync(state)) return state;
      const target = state.notebook?.witnesses.find((w) => w.id === event.command.id);
      if (!target?.available) return state;
      if (event.command.mode === 'ask' && !event.command.question.trim()) return state;
      return {
        ...state,
        asyncStatus: 'interviewing',
        pinOpen: false,
        toast: null,
        lastInterview: { command: event.command, retried: false },
      };
    }

    case 'RETRY_INTERVIEW': {
      if (!canRetryInterview(state) || !state.lastInterview) return state;
      return {
        ...state,
        asyncStatus: 'interviewing',
        pinOpen: false,
        toast: null,
        lastInterview: { ...state.lastInterview, retried: true },
      };
    }

    case 'REQUEST_CONFIRM': {
      if (!canStartAsync(state)) return state;
      if (event.modal.kind === 'file' && event.modal.findings.length === 0) return state;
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

    case 'BEGIN_CONFIRM_ACTION': {
      if (state.asyncStatus !== 'confirming' || state.confirmModal === null) return state;
      const nextStatus: AsyncStatus =
        event.status ?? (state.confirmModal.kind === 'file' ? 'filing' : 'reconstructing');
      return {
        ...state,
        asyncStatus: nextStatus,
        confirmModal: null,
        toast: null,
      };
    }

    case 'OP_SUCCEEDED': {
      if (state.asyncStatus === 'idle') return state;
      const validFindingIds = new Set(
        event.notebook.findings.filter((f) => f.available).map((f) => f.id),
      );
      return {
        ...state,
        asyncStatus: 'idle',
        notebook: event.notebook,
        mode: clampModeForWitness(event.notebook, state.witness, state.mode),
        selectedCard: event.selectedCard ?? state.selectedCard,
        lastDiscovery: event.discovery !== undefined ? event.discovery : state.lastDiscovery,
        selectedFindings: state.selectedFindings.filter((id) => validFindingIds.has(id)),
        question: event.clearQuestion ? '' : state.question,
        toast: event.toast !== undefined ? event.toast : state.toast,
        announcement: event.toast?.text ?? state.announcement,
        modelHealth: state.asyncStatus === 'interviewing' ? 'online' : state.modelHealth,
        modelMessage: state.asyncStatus === 'interviewing' ? 'Minico ready' : state.modelMessage,
      };
    }

    case 'OP_FAILED': {
      if (state.asyncStatus === 'idle') return state;
      return {
        ...state,
        asyncStatus: 'idle',
        toast: { type: 'error', text: event.error },
        announcement: event.error,
        modelHealth: event.modelOffline ? 'offline' : state.modelHealth,
        modelMessage: event.modelOffline ? 'Minico offline' : state.modelMessage,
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

    case 'ANNOUNCE': {
      return { ...state, announcement: event.text };
    }

    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}
