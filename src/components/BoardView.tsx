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
import type { BoardPlacements, Notebook, SlotId, WitnessId } from '@/types/game';
import { Lock } from '@/components/Icons';
import { Check, ChatCircleText, FileText, ArrowCounterClockwise } from '@phosphor-icons/react';
import {
  ALL_SLOT_IDS,
  SLOT_COLS,
  SLOT_TIMES,
  SLOT_SUBJECTS,
  slotDescription,
  SLOT_ROWS,
} from '@/lib/constants';

function formatSlotLabel(slot: SlotId): string {
  const { time, subject } = slotDescription(slot);
  return `${time.short} · ${subject.label}`;
}

export interface BoardViewProps {
  notebook: Notebook | null;
  draftBoard: BoardPlacements;
  confrontSlot: SlotId;
  pinnedCount: number;
  busy: boolean;
  onChangeSlot: (slot: SlotId, value: string) => void;
  onChangeConfrontSlot: (slot: SlotId) => void;
  onConfront: () => void;
  onAskArthurReconstruct: () => void;
  onSubmitBoard: () => void;
  onRequestRewind: (witnessId: WitnessId) => void;
}

export function BoardView({
  notebook,
  draftBoard,
  confrontSlot,
  pinnedCount,
  busy,
  onChangeSlot,
  onChangeConfrontSlot,
  onConfront,
  onAskArthurReconstruct,
  onSubmitBoard,
  onRequestRewind,
}: BoardViewProps) {
  const board = notebook?.board ?? {};
  const opts = notebook?.slotOptions;
  const locked = Object.keys(board).length > 0;
  const arthur = notebook?.witnesses.find((w) => w.id === 'arthur');
  const pass = arthur?.pass ?? 1;

  const filledCount = ALL_SLOT_IDS.filter((slot) => {
    const value = locked ? board[slot] : draftBoard[slot];
    return typeof value === 'string' && value !== '' && value !== 'unknown';
  }).length;

  return (
    <div className="investigation-view reconstruction-ledger">
      <section className="reconstruction-sheet" data-locked={locked || undefined} aria-label="Timeline reconstruction">
        <div className="reconstruction-sheet-heading">
          <div>
            <h2>Arthur's account</h2>
            <span className="reconstruction-status" data-locked={locked || undefined}>
              {locked && <Lock size={13} aria-hidden="true" />}
              {locked ? 'On record' : 'Draft'} · Pass {pass}
            </span>
          </div>
          {!locked && (
            <div className="reconstruction-completion">
              <span aria-live="polite"><strong>{filledCount}</strong> / {ALL_SLOT_IDS.length} set</span>
              <div
                className="reconstruction-tally"
                role="progressbar"
                aria-label="Board placements set"
                aria-valuemin={0}
                aria-valuemax={ALL_SLOT_IDS.length}
                aria-valuenow={filledCount}
              >
                {ALL_SLOT_IDS.map((slot, i) => <span key={slot} data-set={i < filledCount || undefined} aria-hidden="true" />)}
              </div>
            </div>
          )}
        </div>
        <Table className="reconstruction-table" aria-label={locked ? 'Recorded placements; select a slot to challenge' : 'Draft board placements'}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="reconstruction-time">Time</TableHead>
              {SLOT_COLS.map((col) => (
                <TableHead key={col} scope="col">
                  <span className="reconstruction-column">
                    <i className={`col-dot ${col}`} aria-hidden="true" />
                    {SLOT_SUBJECTS[col].label}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {SLOT_ROWS.map((row) => (
              <TableRow key={row}>
                <th scope="row" className="reconstruction-time">
                  {SLOT_TIMES[row].short}
                </th>
                {SLOT_COLS.map((col) => {
                  const key = `${row}-${col}` as SlotId;
                  const val = locked ? (board[key] ?? 'unknown') : (draftBoard[key] ?? 'unknown');
                  const choices = opts?.[key] ?? ['unknown'];
                  const valueLabel = val === 'unknown' ? (locked ? 'Unknown' : 'Not set') : val;
                  return (
                    <TableCell key={key} className="reconstruction-cell">
                      {locked ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className="reconstruction-token"
                          data-subject={col}
                          data-unknown={val === 'unknown' || undefined}
                          aria-label={`Challenge ${formatSlotLabel(key)}: ${valueLabel}`}
                          aria-pressed={confrontSlot === key}
                          disabled={busy}
                          onClick={() => onChangeConfrontSlot(key)}
                        >
                          <span className="reconstruction-piece" aria-hidden="true" />
                          <span>{valueLabel}</span>
                          {confrontSlot === key && <Check size={12} weight="bold" aria-hidden="true" className="reconstruction-selected-mark" />}
                        </Button>
                      ) : (
                        <Select
                          value={val}
                          onValueChange={(next) => onChangeSlot(key, next)}
                          disabled={busy || !notebook}
                        >
                          <SelectTrigger
                            size="sm"
                            className="reconstruction-token"
                            data-subject={col}
                            data-unknown={val === 'unknown' || undefined}
                            aria-label={`${SLOT_TIMES[row].short} ${col}`}
                          >
                            <span className="reconstruction-piece" aria-hidden="true" />
                            <SelectValue>{valueLabel}</SelectValue>
                          </SelectTrigger>
                          <SelectContent position="popper" className="archival-popover reconstruction-options">
                            {choices.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option === 'unknown' ? 'Not set' : option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <div className="reconstruction-action-dock" aria-label={locked ? 'Recorded account actions' : 'Draft board actions'}>
        {locked ? (
          <>
            <div className="reconstruction-challenge">
              <label htmlFor="confront-slot">Challenge slot</label>
              <Select
                value={confrontSlot}
                onValueChange={(next) => onChangeConfrontSlot(next as SlotId)}
                disabled={busy}
              >
                <SelectTrigger id="confront-slot" className="reconstruction-target" aria-label="Challenge slot">
                  <SelectValue>{formatSlotLabel(confrontSlot)}</SelectValue>
                </SelectTrigger>
                <SelectContent position="popper" className="archival-popover reconstruction-options">
                  {ALL_SLOT_IDS.map((slot) => (
                    <SelectItem key={slot} value={slot}>{formatSlotLabel(slot)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="reconstruction-guidance" aria-live="polite">
              {pinnedCount > 0 ? pinnedCount + ' attached exhibit' + (pinnedCount === 1 ? '' : 's') : 'No exhibits attached'} · Select a recorded cell, or revise in a second pass.
            </p>
            <div className="investigation-actions">
              <Button type="button" disabled={busy} onClick={onConfront}>
                <ChatCircleText size={16} weight="regular" aria-hidden="true" /> Confront Arthur
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy || !arthur?.canRewind}
                onClick={() => onRequestRewind('arthur')}
              >
                <ArrowCounterClockwise size={16} weight="regular" aria-hidden="true" /> Second pass
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="reconstruction-guidance">Place tokens or ask Arthur for his account.</p>
            <div className="investigation-actions">
              <Button type="button" variant={filledCount === 0 ? 'default' : 'secondary'} disabled={busy || !notebook} onClick={onAskArthurReconstruct}>
                <ChatCircleText size={16} weight="regular" aria-hidden="true" /> Ask Arthur
              </Button>
              <Button type="button" variant={filledCount > 0 ? 'default' : 'secondary'} disabled={busy || !notebook} onClick={onSubmitBoard}>
                <FileText size={16} weight="regular" aria-hidden="true" /> Submit board
              </Button>
            </div>
          </>
        )}
        {busy && <p className="reconstruction-busy" role="status">Updating case record…</p>}
      </div>
    </div>
  );
}
