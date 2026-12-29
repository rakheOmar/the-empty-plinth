import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
      <Table className="grid-table">
        <TableHeader>
          <TableRow className="border-0 hover:bg-transparent">
            <TableHead scope="col" className="h-auto w-12 px-1 py-1.5 text-left text-[11.5px] font-medium text-[#5f5e5a]">
              Time
            </TableHead>
            {SLOT_COLS.map((col) => (
              <TableHead
                key={col}
                scope="col"
                className="h-auto px-1 py-1.5 text-center text-[11.5px] font-medium text-[#5f5e5a]"
              >
                <span className="col-head">
                  <i className={`col-dot ${col}`} aria-hidden="true" />
                  {col[0].toUpperCase() + col.slice(1)}
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {SLOT_ROWS.map((row, rowIndex) => (
            <TableRow key={row} className="border-[rgb(0_0_0/0.085)] hover:bg-transparent">
              <th scope="row" className="px-1 py-1.5 text-left text-[11.5px] font-medium text-[#5f5e5a]">
                {SLOT_ROW_LABELS[rowIndex]}
              </th>
              {SLOT_COLS.map((col) => {
                const key = `${row}-${col}` as SlotId;
                const val = locked ? (board[key] ?? 'unknown') : (draftBoard[key] ?? 'unknown');
                const choices = opts?.[key] ?? ['unknown'];
                return (
                  <TableCell key={key} className="px-[3px] py-1 text-center align-middle">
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
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>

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
            <Button
              type="button"
              disabled={interviewBusy || busy}
              onClick={onConfront}
            >
              Confront Arthur
            </Button>
          </div>
        </>
      ) : (
        <div className="btn-row">
          <Button
            type="button"
            disabled={interviewBusy || busy || !notebook}
            onClick={onAskArthurReconstruct}
          >
            Ask Arthur
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={busy || interviewBusy || !notebook}
            onClick={onSubmitBoard}
          >
            Submit board
          </Button>
        </div>
      )}
    </>
  );
}
