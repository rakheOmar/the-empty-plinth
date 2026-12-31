import type { SoundName } from '@/lib/sound';
import type { GameEvent, GameMachineState } from '@/state/game-machine';

export type CueSink = (name: SoundName) => void | Promise<void>;

export function playCueSafely(play: CueSink, name: SoundName): void {
  try {
    void Promise.resolve(play(name)).catch(() => {});
  } catch {}
}

const changed = (before: readonly string[], after: readonly string[]): boolean =>
  before.length !== after.length || before.some((value, index) => value !== after[index]);

export function cueForAcceptedEvent(
  event: GameEvent,
  before: GameMachineState,
  after: GameMachineState,
): SoundName | null {
  if (before === after) return null;

  switch (event.type) {
    case 'SET_DRAFT_SLOT':
      return (before.draftBoard[event.slot] ?? 'unknown') !== (after.draftBoard[event.slot] ?? 'unknown') &&
        after.notebook?.slotOptions[event.slot]?.includes(after.draftBoard[event.slot] ?? 'unknown') ? 'tab' : null;
    case 'SET_CONFRONT_SLOT':
      return before.confrontSlot !== after.confrontSlot ? 'tab' : null;
    case 'PREPARE_INTERVIEW_DRAFT':
    case 'PREPARE_PASS_QUESTION':
    case 'PREPARE_EXHIBIT_PAIR':
    case 'PREPARE_SINGLE_EXHIBIT':
    case 'PIN_CARDS':
    case 'CLEAR_PINS':
    case 'TOGGLE_PIN':
    case 'UNPIN':
      return changed(before.pinned, after.pinned) ? 'paper' : null;
    case 'TOGGLE_FINDING':
      return before.selectedFindings.includes(event.findingId) !== after.selectedFindings.includes(event.findingId) &&
        Boolean(after.notebook?.findings.some(finding => finding.id === event.findingId && finding.available && !finding.blocked)) ? 'tab' : null;
    case 'SELECT_CARD':
      return before.selectedCard !== after.selectedCard &&
        Boolean(after.notebook?.cards.some(card => card.id === after.selectedCard)) ? 'paper' : null;
    case 'SELECT_WITNESS':
      return before.witness !== after.witness ? 'tab' : null;
    case 'SELECT_CAST':
      return before.selectedCast !== after.selectedCast ? 'tab' : null;
    case 'SET_MODE':
      return before.mode !== after.mode ? 'tab' : null;
    case 'SET_STANCE':
      return before.stance !== after.stance ? 'tab' : null;
    case 'SET_TOAST':
      return after.toast?.type === 'error' ? 'error' : null;
    default:
      return null;
  }
}
