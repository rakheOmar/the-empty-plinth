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
import { Check, ChatCircleText, FileText, ArrowCounterClockwise, Plus, CaretRight } from '@phosphor-icons/react';
import {
  ALL_SLOT_IDS,
  SLOT_COLS,
  SLOT_TIMES,
  SLOT_SUBJECTS,
  slotDescription,
  SLOT_ROWS,
} from '@/lib/constants';

import { challengeEvidence, draftBoardProblem } from '@/lib/board-proof';

function formatSlotLabel(slot: SlotId): string {
  const { time, subject } = slotDescription(slot);
  return `${time.short} · ${subject.label}`;
}

export interface BoardViewProps {
  notebook: Notebook | null;
  closed?: boolean;
  draftBoard: BoardPlacements;
  confrontSlot: SlotId;
  pinned: string[];
  onTogglePin: (cardId: string) => void;
  onOpenLeads: () => void;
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
  closed = Boolean(notebook?.filed),
  draftBoard,
  confrontSlot,
  pinned,
  onTogglePin,
  onOpenLeads,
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
  const proof = !closed && locked && notebook ? challengeEvidence(notebook, confrontSlot, pinned) : null;
  const draftProblem = !closed && !locked && notebook ? draftBoardProblem(notebook, draftBoard, pinned) : null;

  const filledCount = ALL_SLOT_IDS.filter((slot) => {
    const value = locked ? board[slot] : draftBoard[slot];
    return typeof value === 'string' && value !== '' && value !== 'unknown';
  }).length;

  if (closed && !locked) {
    return (
      <div className="investigation-view reconstruction-ledger">
        <section className="reconstruction-sheet" aria-label="Filed reconstruction record">
          <div className="reconstruction-sheet-heading"><h2>No reconstruction recorded</h2></div>
          <p className="reconstruction-origin-note">The case was filed without recording a door reconstruction. This record is read-only.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="investigation-view reconstruction-ledger">
      <section className="reconstruction-sheet" data-locked={locked || undefined} aria-label="Timeline reconstruction">
        <div className="reconstruction-sheet-heading">
          <div>
            <h2>Door reconstruction</h2>
            <span className="reconstruction-status" data-locked={locked || undefined}>
              {locked && <Lock size={13} aria-hidden="true" />}
              {closed ? 'Filed case · Read only' : locked ? 'On record (not verified)' : 'Investigator sketch'} · Pass {pass}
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
        <Table className="reconstruction-table" aria-label={closed ? 'Recorded placements, read only' : locked ? 'Recorded placements; select a slot to challenge' : 'Investigator sketch of the door incident'}>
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
                <th scope="row" className="reconstruction-time" title={SLOT_TIMES[row].precise}>
                  {SLOT_TIMES[row].short}
                  {row === '1844' && <span className="reconstruction-seconds">:30</span>}
                </th>
                {SLOT_COLS.map((col) => {
                  const key = `${row}-${col}` as SlotId;
                  const val = locked ? (board[key] ?? 'unknown') : (draftBoard[key] ?? 'unknown');
                  const choices = opts?.[key] ?? ['unknown'];
                  const valueLabel = val === 'unknown' ? (locked ? 'Unknown' : 'Not set') : val;
                  return (
                    <TableCell key={key} className="reconstruction-cell">
                      {closed ? (
                        <div className="reconstruction-token pointer-events-none" data-subject={col} data-unknown={val === 'unknown' || undefined}>
                          <span className="reconstruction-piece" aria-hidden="true" />
                          <span>{valueLabel}</span>
                        </div>
                      ) : locked ? (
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
        <p className="reconstruction-origin-note">{locked
          ? 'A placement is a recorded account or hypothesis, not a verified fact.'
          : 'Operator = whoever held the interior override. Sketch a theory, or ask Arthur to place the tokens.'}</p>
      </section>

      {!closed && locked && (
        <section className="reconstruction-proof-sheet" aria-label="Collected proof for the selected position">
          {proof?.cards.length ? (
            <details className="reconstruction-proof" open={!proof.ready}>
              <summary><FileText size={15} aria-hidden="true" /> Related exhibits <span>{proof.cards.filter(card => pinned.includes(card.id)).length}/{proof.cards.length} attached</span></summary>
              <ul>
                {proof.cards.map(card => (
                  <li key={card.id}>
                    <Button type="button" variant="ghost" className="reconstruction-proof-choice" aria-pressed={pinned.includes(card.id)} aria-label={`${pinned.includes(card.id) ? 'Detach' : 'Attach'} ${card.title}`} disabled={busy} onClick={() => onTogglePin(card.id)}>
                      <span>{card.title}</span>
                      {pinned.includes(card.id) ? <Check size={15} weight="bold" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                    </Button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {proof?.knownPosition && !proof.hasProof && (
            <Button type="button" variant="ghost" className="reconstruction-open-leads" onClick={onOpenLeads}>Check leads <CaretRight size={14} aria-hidden="true" /></Button>
          )}
        </section>
      )}

      {!closed && <div className="reconstruction-action-dock" aria-label={locked ? 'Recorded account actions' : 'Draft board actions'}>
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
              {!proof?.knownPosition ? 'This slot has no definite placement yet. Choose a recorded position.'
                : proof.ready ? 'The attached records support a challenge.'
                : proof.cards.some(card => !pinned.includes(card.id)) ? 'Compare this position with the related records. Attach the evidence you want to use.'
                : proof.hasProof ? 'Your attached records do not establish a contradiction here.'
                : 'You need direct evidence for this position. Check the open leads.'}
            </p>
            <div className="investigation-actions">
              <Button type="button" disabled={busy || !proof?.ready} onClick={onConfront}>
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
            <p className="reconstruction-guidance" role={draftProblem ? 'alert' : undefined}>
              {draftProblem ?? (filledCount === 0
                ? 'Set at least one position to record a theory, or ask Arthur.'
                : 'Your sketch is not testimony or proof. Leave uncertain positions unset.')}
            </p>
            <div className="investigation-actions">
              <Button type="button" variant={filledCount === 0 ? 'default' : 'secondary'} disabled={busy || !notebook} onClick={onAskArthurReconstruct}>
                <ChatCircleText size={16} weight="regular" aria-hidden="true" /> Ask Arthur
              </Button>
              <Button type="button" variant={filledCount > 0 ? 'default' : 'secondary'} disabled={busy || !notebook || filledCount === 0 || Boolean(draftProblem)} onClick={onSubmitBoard}>
                <FileText size={16} weight="regular" aria-hidden="true" /> Record sketch
              </Button>
            </div>
          </>
        )}
        {busy && <p className="reconstruction-busy" role="status">Updating case record…</p>}
      </div>}
    </div>
  );
}
