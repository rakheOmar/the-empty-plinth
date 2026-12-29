import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { BoardPlacements, Notebook, SlotId } from '@/types/game';
import {
  ALL_SLOT_IDS,
  SLOT_COLS,
  SLOT_ROW_LABELS,
  SLOT_ROWS,
} from '@/lib/constants';

export interface BoardViewProps {
  notebook: Notebook | null;
  draftBoard: BoardPlacements;
  confrontSlot: SlotId;
  busy: boolean;
  interviewBusy: boolean;
  onChangeSlot: (slot: SlotId, value: string) => void;
  onChangeConfrontSlot: (slot: SlotId) => void;
  onConfront: () => void;
  onAskArthurReconstruct: () => void;
  onSubmitBoard: () => void;
}

export function BoardView({
  notebook,
  draftBoard,
  confrontSlot,
  busy,
  interviewBusy,
  onChangeSlot,
  onChangeConfrontSlot,
  onConfront,
  onAskArthurReconstruct,
  onSubmitBoard,
}: BoardViewProps) {
  const board = notebook?.board ?? {};
  const opts = notebook?.slotOptions;
  const locked = Object.keys(board).length > 0;

  return (
    <>
      <table className="grid-table">
        <thead>
          <tr>
            <th scope="col">Time</th>
            {SLOT_COLS.map((col) => (
              <th key={col} scope="col">
                <span className="col-head">
                  <i className={`col-dot ${col}`} aria-hidden="true" />
                  {col[0].toUpperCase() + col.slice(1)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SLOT_ROWS.map((row, rowIndex) => (
            <tr key={row}>
              <th scope="row">{SLOT_ROW_LABELS[rowIndex]}</th>
              {SLOT_COLS.map((col) => {
                const key = `${row}-${col}` as SlotId;
                const val = locked ? (board[key] ?? 'unknown') : (draftBoard[key] ?? 'unknown');
                const choices = opts?.[key] ?? ['unknown'];
                return (
                  <td key={key}>
                    <Select
                      value={val}
                      onValueChange={(next) => onChangeSlot(key, next)}
                      disabled={!notebook || locked}
                    >
                      <SelectTrigger
                        size="sm"
                        className="slot-select w-full justify-between px-2 border-0 shadow-none"
                        aria-label={`${SLOT_ROW_LABELS[rowIndex]} ${col}`}
                      >
                        <SelectValue>
                          {val === 'unknown' ? '—' : val}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent position="popper" className="archival-popover">
                        {choices.map((option) => (
                          <SelectItem key={option} value={option} className="text-xs">
                            {option === 'unknown' ? '—' : option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {locked ? (
        <>
          <label className="field-lbl" htmlFor="confront-slot">
            Challenge slot
          </label>
          <Select
            value={confrontSlot}
            onValueChange={(next) => onChangeConfrontSlot(next as SlotId)}
          >
            <SelectTrigger
              id="confront-slot"
              className="inline-select w-full border-0 shadow-none"
              aria-label="Challenge slot"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" className="archival-popover">
              {ALL_SLOT_IDS.map((slot) => (
                <SelectItem key={slot} value={slot} className="text-xs">
                  {slot}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="btn-row">
            <button
              type="button"
              className="btn-primary"
              disabled={interviewBusy || busy}
              onClick={onConfront}
            >
              Confront Arthur
            </button>
          </div>
        </>
      ) : (
        <div className="btn-row">
          <button
            type="button"
            className="btn-primary"
            disabled={interviewBusy || busy || !notebook}
            onClick={onAskArthurReconstruct}
          >
            Ask Arthur
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy || interviewBusy || !notebook}
            onClick={onSubmitBoard}
          >
            Submit board
          </button>
        </div>
      )}
    </>
  );
}
