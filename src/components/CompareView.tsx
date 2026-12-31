import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Notebook, WitnessId } from '@/types/game';
import { ALL_SLOT_IDS, SLOT_ROWS, SLOT_TIMES, formatSlotValue, slotDescription, WITNESS_NAME } from '@/lib/constants';
import { ArrowClockwise, Lock } from '@/components/Icons';
import { VerbalPassComparison } from '@/components/VerbalPassComparison';
import type { PassQuestionDraft } from '@/lib/pass-comparison';
import '@/styles/polish-records.css';

export interface CompareViewProps {
  notebook: Notebook | null;
  closed?: boolean;
  witness: WitnessId;
  busy: boolean;
  onOpenBoard: () => void;
  onRequestRewind: (witnessId: WitnessId) => void;
  onSelectWitness?: (witnessId: WitnessId) => void;
  onPrepareSameQuestion?: (draft: PassQuestionDraft) => void;
}

export function CompareView({ notebook, closed = Boolean(notebook?.filed), witness, busy, onOpenBoard, onRequestRewind, onSelectWitness, onPrepareSameQuestion }: CompareViewProps) {
  const witnesses = notebook?.witnesses ?? [];
  const passes = notebook?.passes ?? [];
  const p1 = passes.find((p) => p.pass === 1);
  const p2 = passes.find((p) => p.pass === 2);
  const keys = ALL_SLOT_IDS.filter((key) => p1?.board[key] !== undefined || p2?.board[key] !== undefined);
  const currentW = notebook?.witnesses.find((w) => w.id === witness);
  const witnessName = WITNESS_NAME[witness];
  const firstName = witnessName.split(' ')[0];
  const comparable = Boolean(p1 && p2);
  const changed = comparable ? keys.filter((key) => p1?.board[key] !== p2?.board[key]).length : 0;
  const passStatus = comparable ? `${changed} of ${keys.length} changed` : 'One pass recorded';
  const canRewind = !closed && Boolean(currentW?.canRewind);
  const rewindLockedReason = closed ? 'The case is closed. Old passes are read-only.' : currentW?.signed
    ? 'Signed off. No second pass after a formal statement or agreement.'
    : currentW?.pass === 2 ? 'Already on their second pass.' : null;

  return (
    <section className="narrative-view narrative-compare case-compare" aria-label="Compare witness statements">
      {onSelectWitness && witnesses.length > 0 && (
        <div className="investigation-actions" role="group" aria-label="Compare witness">
          {witnesses.map((entry) => {
            const active = entry.id === witness;
            const status = entry.signed ? 'signed' : `P${entry.pass}`;
            return (
              <Button
                key={entry.id}
                type="button"
                size="sm"
                variant={active ? 'default' : 'secondary'}
                aria-pressed={active}
                disabled={!entry.available}
                onClick={() => onSelectWitness(entry.id)}
              >
                {entry.title.split(' ')[0]} · {status}
              </Button>
            );
          })}
        </div>
      )}
      {canRewind ? (
        <div className="case-rewind-panel" data-status="available">
          <div className="case-rewind-info">
            <h3>Second pass: {witnessName}</h3>
            <p>Resets unverified placements; keeps your sketch, exhibits, and signed statements. Ask the same question again to see if the story holds.</p>
          </div>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onRequestRewind(witness)}>
            <ArrowClockwise size={15} aria-hidden="true" /> Start second pass for {firstName}
          </Button>
        </div>
      ) : rewindLockedReason && (
        <div className="case-rewind-panel case-rewind-locked" data-status={currentW?.signed ? 'signed' : 'second-pass'}>
          <Lock size={16} aria-hidden="true" />
          <div className="case-rewind-info"><h3>Second pass: {witnessName}</h3><p>{rewindLockedReason}</p></div>
        </div>
      )}
      <VerbalPassComparison notebook={notebook} witness={witness} closed={closed} busy={busy} onPrepareSameQuestion={onPrepareSameQuestion} />
      {keys.length > 0 ? (
        <div className="narrative-paper case-pass-folio">
          <header className="case-record-heading">
            <h2>Recorded door placements · Arthur Bell</h2>
            <span className="case-record-count">{passStatus}</span>
          </header>
          <Table className="case-pass-table" aria-label="Recorded door placements · Arthur Bell by time and pass">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Subject</TableHead>
                <TableHead scope="col">Pass 1{!p1 && <span className="case-pass-not-recorded">Not recorded</span>}</TableHead>
                <TableHead scope="col">Pass 2{!p2 && <span className="case-pass-not-recorded">Not recorded</span>}</TableHead>
              </TableRow>
            </TableHeader>
            {SLOT_ROWS.map((row) => {
              const slots = keys.filter((key) => key.startsWith(`${row}-`));
              if (slots.length === 0) return null;
              return (
                <TableBody key={row}>
                  <TableRow className="case-pass-time">
                    <th colSpan={3} scope="rowgroup">{SLOT_TIMES[row].precise}</th>
                  </TableRow>
                  {slots.map((key) => {
                    const a = p1?.board[key];
                    const b = p2?.board[key];
                    const diff = comparable && a !== b;
                    const contradiction = diff && a !== undefined && b !== undefined && a !== 'unknown' && b !== 'unknown';
                    const { subject } = slotDescription(key);
                    return (
                      <TableRow key={key} className="case-pass-row" data-changed={diff} data-contradiction={contradiction}>
                        <th scope="row">{subject.label}</th>
                        <TableCell className={a === undefined ? 'case-pass-missing' : undefined}>
                          {a === undefined ? '—' : formatSlotValue(a)}
                        </TableCell>
                        <TableCell className={b === undefined ? 'case-pass-missing' : undefined}>
                          <span>{b === undefined ? '—' : formatSlotValue(b)}</span>
                          {diff && <span className="case-pass-change">{contradiction ? 'Conflicting values' : 'Changed'}</span>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              );
            })}
          </Table>
          <div className="case-pass-footer">
            <p>These are witness accounts, not confirmed facts. Your own sketches stay separate on the Board.</p>
            <Button type="button" variant="secondary" onClick={onOpenBoard}>Open board</Button>
          </div>
        </div>
      ) : (
        <div className="narrative-paper case-pass-folio" aria-busy={!notebook}>
          <header className="case-record-heading">
            <h2>Recorded door placements · Arthur Bell</h2>
          </header>
          {passes.length > 0 && (
            <div className="case-pass-register" aria-label="Available reconstruction passes">
              <div><strong>Pass 1</strong><span>{p1 ? 'No placements' : 'Not recorded'}</span></div>
              <div><strong>Pass 2</strong><span>{p2 ? 'No placements' : 'Not recorded'}</span></div>
            </div>
          )}
          <div className="case-record-empty">
            <h3>{notebook ? 'No reconstruction recorded' : 'Opening notebook…'}</h3>
            <p>{closed ? 'No reconstruction was recorded before filing.' : notebook ? 'Ask Arthur to walk through the timeline on the Board. Your sketches don’t show up here.' : 'Loading reconstructions…'}</p>
            {notebook && <Button type="button" variant="secondary" className="case-empty-action" onClick={onOpenBoard}>Open reconstruction board</Button>}
          </div>
        </div>
      )}
    </section>
  );
}
