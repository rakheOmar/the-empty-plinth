import { useEffect, useState } from 'react';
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
  formatSlotLabel,
  formatSlotValue,
  SLOT_ROWS,
} from '@/lib/constants';

import {
  challengeEvidence, draftBoardProblem, finishChallenge, nextSupportedChallenge, startChallenge,
  type ChallengeAttempt, type ChallengeOutcome,
} from '@/lib/board-proof';

export function ChallengeResultNotice({
  outcome: result, nextChallenge, onSelectNext,
}: {
  outcome: ChallengeOutcome;
  nextChallenge?: SlotId;
  onSelectNext: (slot: SlotId) => void;
}) {
  return (
    <div className="reconstruction-result" data-outcome={result.kind} role="status" aria-live="polite">
      <div className="reconstruction-result-line">
        {(result.kind === 'revised' || result.kind === 'withdrawn') && <Check size={16} weight="fill" aria-hidden="true" />}
        <strong>{result.kind === 'revised' ? 'Placement revised' : result.kind === 'withdrawn' ? 'Placement withdrawn' : result.kind === 'unchanged' ? 'Placement unchanged' : 'No revision recorded'}</strong>
      </div>
      {result.kind === 'revised' || result.kind === 'withdrawn' ? (
        <p>
          {formatSlotLabel(result.slot)}: <strong>{formatSlotValue(result.before)}</strong>
          <span aria-hidden="true"> → </span><span className="sr-only"> to </span>
          <strong>{formatSlotValue(result.after)}</strong>
        </p>
      ) : (
        <p>{result.kind === 'unchanged'
          ? 'A response was recorded, but this position did not change.'
          : 'No new challenge response was recorded. Review the error and try again.'}</p>
      )}
      {result.otherChanges.length > 0 && <p>Other recorded positions changed: {result.otherChanges.slice(0, 2).map(slot => formatSlotLabel(slot)).join(', ')}{result.otherChanges.length > 2 ? ' and ' + (result.otherChanges.length - 2) + ' more' : ''}.</p>}
      {nextChallenge && (
        <Button type="button" variant="ghost" className="reconstruction-next-challenge" onClick={() => onSelectNext(nextChallenge)}>
          Next challenge: {formatSlotLabel(nextChallenge)} <CaretRight size={13} aria-hidden="true" />
        </Button>
      )}
      {!nextChallenge && (result.kind === 'revised' || result.kind === 'withdrawn') && (
        <p>Check the other slots or chase any open leads.</p>
      )}
    </div>
  );
}

export interface BoardViewProps {
  notebook: Notebook | null;
  closed?: boolean;
  draftBoard: BoardPlacements;
  boardView?: 'account' | 'sketch';
  onBoardViewChange?: (view: 'account' | 'sketch') => void;
  confrontSlot: SlotId;
  pinned: string[];
  onTogglePin: (cardId: string) => void;
  onOpenLeads: () => void;
  busy: boolean;
  canEditSketchWhileInterviewing?: boolean;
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
  boardView = 'account',
  onBoardViewChange,
  confrontSlot,
  pinned,
  onTogglePin,
  onOpenLeads,
  busy,
  canEditSketchWhileInterviewing = false,
  onChangeSlot,
  onChangeConfrontSlot,
  onConfront,
  onAskArthurReconstruct,
  onSubmitBoard,
  onRequestRewind,
}: BoardViewProps) {
  const sketchControlsBusy = busy && !(canEditSketchWhileInterviewing && !closed);
  const board = notebook?.board ?? {};
  const opts = notebook?.slotOptions;
  const savedSketch = notebook?.investigatorSketch ?? {};
  const hasSavedSketch = Object.keys(savedSketch).length > 0;
  const hasAccount = Object.keys(board).length > 0;
  const locked = hasAccount && (boardView === 'account' || closed && !hasSavedSketch);
  const sketch = closed ? savedSketch : draftBoard;
  const savedMatching = hasSavedSketch && ALL_SLOT_IDS.every(slot =>
    (savedSketch[slot] ?? 'unknown') === (draftBoard[slot] ?? 'unknown'));
  const arthur = notebook?.witnesses.find((w) => w.id === 'arthur');
  const pass = arthur?.pass ?? 1;
  const proof = !closed && locked && notebook ? challengeEvidence(notebook, confrontSlot, pinned) : null;
  const draftProblem = !closed && !locked && notebook ? draftBoardProblem(notebook, draftBoard, pinned) : null;

  const [attempt, setAttempt] = useState<ChallengeAttempt | null>(null);
  const [outcome, setOutcome] = useState<ChallengeOutcome | null>(null);

  useEffect(() => {
    if (!attempt || busy || !notebook) return;
    setOutcome(finishChallenge(attempt, notebook));
    setAttempt(null);
  }, [attempt, busy, notebook]);

  const result = !closed && !busy && outcome?.slot === confrontSlot &&
    outcome.pass === pass && outcome.turnCount === notebook?.transcript.arthur.length ? outcome : null;
  const nextChallenge = result && notebook && (result.kind === 'revised' || result.kind === 'withdrawn')
    ? nextSupportedChallenge(notebook, result.slot, pinned) : undefined;

  function selectChallenge(slot: SlotId) {
    if (slot !== confrontSlot) setOutcome(null);
    onChangeConfrontSlot(slot);
  }

  function confront() {
    if (!notebook || busy || !proof?.ready) return;
    setOutcome(null);
    setAttempt(startChallenge(notebook, confrontSlot));
    onConfront();
  }

  const filledCount = ALL_SLOT_IDS.filter((slot) => {
    const value = locked ? board[slot] : sketch[slot];
    return typeof value === 'string' && value !== '' && value !== 'unknown';
  }).length;

  if (closed && !hasAccount && !hasSavedSketch) {
    const earlierAccount = notebook?.passes.some(record =>
      record.pass < pass && ALL_SLOT_IDS.some(slot => record.board[slot] !== undefined));
    return (
      <div className="investigation-view reconstruction-ledger">
        <section className="reconstruction-sheet" aria-label="Filed reconstruction record">
          <div className="reconstruction-sheet-heading"><h2>{earlierAccount ? 'No reconstruction in the current pass' : 'No reconstruction recorded'}</h2></div>
          <p className="reconstruction-origin-note">{earlierAccount
            ? 'Earlier recorded account remains in Passes. This record is read-only.'
            : 'The case was filed without recording a door reconstruction. This record is read-only.'}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="investigation-view reconstruction-ledger">
      <section className="reconstruction-sheet" data-locked={locked || undefined} aria-label="Timeline reconstruction">
        {hasAccount && (!closed || hasSavedSketch) && (
          <div className="investigation-actions" role="group" aria-label="Board source">
            <Button type="button" size="sm" variant={locked ? 'default' : 'secondary'} aria-pressed={locked} disabled={sketchControlsBusy} onClick={() => onBoardViewChange?.('account')}>Arthur’s account</Button>
            <Button type="button" size="sm" variant={locked ? 'secondary' : 'default'} aria-pressed={!locked} disabled={sketchControlsBusy} onClick={() => onBoardViewChange?.('sketch')}>Investigator sketch</Button>
          </div>
        )}
        <div className="reconstruction-sheet-heading">
          <div>
            <h2>Door reconstruction</h2>
            <span className="reconstruction-status" data-locked={locked || undefined}>
              {locked && <Lock size={13} aria-hidden="true" />}
              {locked ? <> {closed ? 'Filed witness account · Read only' : 'On record (not verified)'} · Pass {pass}</>
                : closed ? 'Saved investigator sketch · Read only' : savedMatching ? 'Saved investigator sketch' : 'Investigator sketch'}
            </span>
          </div>
          {!locked && !closed && (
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
        <Table className="reconstruction-table" aria-label={locked ? (closed ? 'Recorded placements, read only' : 'Recorded placements; select a slot to challenge') : (closed ? 'Saved investigator sketch, read only' : 'Investigator sketch of the door incident')}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="reconstruction-time">Time</TableHead>
              {SLOT_COLS.map((col) => {
                const colChoices = [...new Set(SLOT_ROWS.flatMap(row => opts?.[`${row}-${col}` as SlotId] ?? []))].filter(v => v !== 'unknown');
                const colHint = colChoices.length > 0 ? `Options: ${colChoices.map(v => formatSlotValue(v)).join(', ')}` : undefined;
                return (
                  <TableHead key={col} scope="col" title={colHint}>
                    <span className="reconstruction-column">
                      <i className={`col-dot ${col}`} aria-hidden="true" />
                      {SLOT_SUBJECTS[col].label}
                    </span>
                  </TableHead>
                );
              })}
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
                  const val = locked ? (board[key] ?? 'unknown') : (sketch[key] ?? 'unknown');
                  const choices = opts?.[key] ?? ['unknown'];
                  const valueLabel = formatSlotValue(val, locked || closed ? 'Unknown' : 'Not set');
                  const cellReady = !closed && locked && notebook ? challengeEvidence(notebook, key, pinned).ready : false;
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
                          data-conflict={cellReady || undefined}
                          aria-label={`Challenge ${formatSlotLabel(key)}: ${valueLabel}${cellReady ? ' (contradicted by attached exhibits)' : ''}`}
                          aria-pressed={confrontSlot === key}
                          disabled={busy}
                          onClick={() => selectChallenge(key)}
                        >
                          <span className="reconstruction-piece" aria-hidden="true" />
                          <span>{valueLabel}</span>
                          {confrontSlot === key && <Check size={12} weight="fill" aria-hidden="true" className="reconstruction-selected-mark" />}
                        </Button>
                      ) : (
                        <Select
                          modal={false}
                          value={val}
                          onValueChange={(next) => { if (next !== null) onChangeSlot(key, next); }}
                          disabled={sketchControlsBusy || !notebook}
                        >
                          <SelectTrigger
                            size="sm"
                            className="reconstruction-token"
                            data-subject={col}
                            data-unknown={val === 'unknown' || undefined}
                            aria-label={formatSlotLabel(key)}
                          >
                            <span className="reconstruction-piece" aria-hidden="true" />
                            <SelectValue>{valueLabel}</SelectValue>
                          </SelectTrigger>
                          <SelectContent alignItemWithTrigger={false} className="archival-popover reconstruction-options">
                            {choices.map((option) => (
                              <SelectItem key={option} value={option}>
                                {formatSlotValue(option, 'Not set')}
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
          ? 'Arthur’s version of events, not confirmed fact.'
          : closed ? 'Your own working theory, not testimony.' : 'Operator = whoever held the interior override. Save your theory separately from Arthur’s account.'}</p>
      </section>

      {!closed && locked && (
        <section className="reconstruction-proof-sheet" aria-label="Collected proof for the selected position">
          {proof?.cards.length ? (
            <details className="reconstruction-proof" open={!proof.ready && !result}>
              <summary><FileText size={15} aria-hidden="true" /> Related exhibits <span>{proof.cards.filter(card => pinned.includes(card.id)).length}/{proof.cards.length} attached</span></summary>
              <ul>
                {proof.cards.map(card => (
                  <li key={card.id}>
                    <Button type="button" variant="ghost" className="reconstruction-proof-choice" aria-pressed={pinned.includes(card.id)} aria-label={`${pinned.includes(card.id) ? 'Detach' : 'Attach'} ${card.title}`} disabled={busy} onClick={() => onTogglePin(card.id)}>
                      <span>{card.title}</span>
                      {pinned.includes(card.id) ? <Check size={15} weight="fill" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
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
                modal={false}
                value={confrontSlot}
                onValueChange={(next) => { if (next) selectChallenge(next); }}
                disabled={busy}
              >
                <SelectTrigger id="confront-slot" className="reconstruction-target" aria-label="Challenge slot">
                  <SelectValue>{formatSlotLabel(confrontSlot)}</SelectValue>
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} className="archival-popover reconstruction-options">
                  {ALL_SLOT_IDS.map((slot) => (
                    <SelectItem key={slot} value={slot}>{formatSlotLabel(slot)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {result ? (
              <ChallengeResultNotice outcome={result} nextChallenge={nextChallenge} onSelectNext={selectChallenge} />
            ) : (
              <p className="reconstruction-guidance" aria-live="polite">
                {!proof?.knownPosition ? 'Nothing firm recorded for this slot yet. Pick one that has a value.'
                  : proof.ready ? 'The attached records support a challenge.'
                  : proof.cards.some(card => !pinned.includes(card.id)) ? 'Attach the records that back up your challenge.'
                  : proof.hasProof ? 'These attached records match or don’t contradict this slot. Pick another slot or attach different exhibits.'
                  : 'No evidence for this slot yet. Search open leads first.'}
              </p>
            )}
            <div className="investigation-actions">
              <Button type="button" disabled={busy || !proof?.ready} onClick={confront}>
                <ChatCircleText size={16} weight="fill" aria-hidden="true" /> Confront Arthur
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy || !arthur?.canRewind}
                onClick={() => onRequestRewind('arthur')}
              >
                <ArrowCounterClockwise size={16} weight="fill" aria-hidden="true" /> Second pass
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
              {hasAccount ? (
                <Button type="button" variant="secondary" disabled={sketchControlsBusy} onClick={() => onBoardViewChange?.('account')}>Review Arthur’s account</Button>
              ) : (
                <Button type="button" variant={filledCount === 0 ? 'default' : 'secondary'} disabled={busy || !notebook} onClick={() => { onBoardViewChange?.('account'); onAskArthurReconstruct(); }}>
                  <ChatCircleText size={16} weight="fill" aria-hidden="true" /> Ask Arthur
                </Button>
              )}
              <Button type="button" variant={filledCount > 0 ? 'default' : 'secondary'} disabled={busy || !notebook || filledCount === 0 || savedMatching || Boolean(draftProblem)} onClick={onSubmitBoard}>
                <FileText size={16} weight="fill" aria-hidden="true" /> Save sketch
              </Button>
            </div>
          </>
        )}
        {busy && <p className="reconstruction-busy" role="status">{canEditSketchWhileInterviewing && !closed ? 'Witness answering; edit sketch, save after reply.' : 'Updating case record…'}</p>}
      </div>}
    </div>
  );
}
