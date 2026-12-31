import type { Notebook, WitnessId } from '@/types/game';
import { Button } from '@/components/ui/button';
import { WITNESS_NAME } from '@/lib/constants';
import { compareVerbalRecords, differingParts, repeatablePassQuestions, type PassQuestionDraft, type VerbalRecord } from '@/lib/pass-comparison';
import { isShareableExhibit } from '@/lib/evidence-access';
import '@/styles/pass-comparison.css';

function RecordedWording({ text, other }: { text: string; other?: string }) {
  if (other === undefined || other === text) return <>{text}</>;
  const [before, changed, after] = differingParts(text, other);
  return <>{before}{changed && <mark>{changed}</mark>}{after}</>;
}

const WORDING_FIELDS = ['speech', 'recorded'] as const;

function unmatchedWording(record: VerbalRecord, other: VerbalRecord) {
  return WORDING_FIELDS.filter(field => record[field] && record[field] !== other.speech && record[field] !== other.recorded);
}

function comparableWording(record: VerbalRecord, other: VerbalRecord | undefined, field: (typeof WORDING_FIELDS)[number]): string | undefined {
  if (!other) return undefined;
  const text = record[field];
  if (text === other.speech || text === other.recorded) return text;
  const unmatchedOther = unmatchedWording(other, record);
  if (unmatchedOther.includes(field)) return other[field];
  return unmatchedOther.length === 1 && unmatchedWording(record, other).length === 1 ? other[unmatchedOther[0]] : undefined;
}

function RecordSheet({ notebook, record, other, onPrepare, busy }: { notebook: Notebook; record: VerbalRecord; other?: VerbalRecord; onPrepare?: () => void; busy?: boolean }) {
  const { testimony, speech, recorded } = record;
  return (
    <article className="verbal-pass-entry" aria-label={`Pass ${testimony.pass} · record ${record.position + 1}`}>
      <h4>Pass {testimony.pass} <span>· Record {record.position + 1}</span></h4>
      {testimony.question && <div><p className="verbal-entry-label">Investigator’s question</p><p>{testimony.question}</p></div>}
      {speech && <div><p className="verbal-entry-label">Spoken answer</p><p><RecordedWording text={speech} other={comparableWording(record, other, 'speech')} /></p></div>}
      {recorded && <div><p className="verbal-entry-label">Recorded statement</p><p><RecordedWording text={recorded} other={comparableWording(record, other, 'recorded')} /></p></div>}
      {!speech && !recorded && <p>No spoken or formal line was recorded.</p>}
      <div className="verbal-entry-exhibits">
        <p className="verbal-entry-label">Exhibits shown</p>
        {testimony.shown.length ? <ul>
          {testimony.shown.map((id, index) => {
            const title = notebook.cards.find(card => card.id === id)?.title ?? 'Record title unavailable';
            return <li key={id + index}>{title}{!isShareableExhibit(notebook, id) && <span> · Not shareable</span>}</li>;
          })}
        </ul> : <p>None</p>}
      </div>
      {onPrepare && (
        <div className="verbal-entry-reuse">
          <p>Replace the editable draft with this exact question and no exhibits. You choose what to show; nothing is sent.</p>
          <Button type="button" variant="secondary" className="verbal-prepare-question" disabled={busy} aria-label={`Prepare same question from Pass 1, record ${record.position + 1}`} onClick={onPrepare}>
            Prepare same question
          </Button>
        </div>
      )}
    </article>
  );
}

export function VerbalPassComparison({ notebook, witness, closed, busy, onPrepareSameQuestion }: { notebook: Notebook | null; witness: WitnessId; closed: boolean; busy?: boolean; onPrepareSameQuestion?: (draft: PassQuestionDraft) => void }) {
  const name = WITNESS_NAME[witness];
  if (!notebook) return null;
  const comparison = compareVerbalRecords(notebook.transcript[witness] ?? [], witness);
  const { matched, onlyFirst, onlySecond, firstCount, secondCount } = comparison;
  const total = firstCount + secondCount;
  const changed = matched.filter(pair => pair.changed).length;
  const current = notebook.witnesses.find(item => item.id === witness);
  const hasUnmatched = onlyFirst.length > 0 || onlySecond.length > 0;
  const drafts = !closed && onPrepareSameQuestion ? repeatablePassQuestions(notebook, witness) : null;
  return (
    <section className="narrative-paper verbal-pass-folio" aria-label={`Recorded statements from ${name}`}>
      <header className="case-record-heading">
        <h2>{name}’s witness statements</h2>
        {total > 0 && <span className="case-record-count">{total} recorded</span>}
      </header>
      {total > 0 && (
        <div className="verbal-pass-guidance">
          <p>Compare actual responses from this witness. Highlighted wording differs between comparable records; it is not proof of a contradiction.</p>
          <div className="case-pass-register verbal-pass-register" aria-label="Verbal record counts">
            <div><strong>Pass 1</strong><span>{firstCount ? `${firstCount} record${firstCount === 1 ? '' : 's'}` : 'No verbal records'}</span></div>
            <div><strong>Pass 2</strong><span>{secondCount ? `${secondCount} record${secondCount === 1 ? '' : 's'}` : current?.pass === 2 ? 'No verbal records' : 'Not started'}</span></div>
          </div>
        </div>
      )}
      {matched.length > 0 && (
        <div className="verbal-pass-matched" aria-label="Matched witness records">
          <header><h3>Comparable records</h3><span>{changed} of {matched.length} changed wording</span></header>
          {matched.map(pair => (
            <section className="verbal-pass-pair" key={pair.first.position} aria-label="Same question in both passes">
              <p className="verbal-pair-label">
                Same question
                <span data-different={pair.changed}>{pair.changed ? 'Different wording' : 'Same wording'}{pair.recordStatusChanged ? ' · Record type differs' : ''}{pair.exhibitsChanged ? ' · Exhibits differ' : ''}</span>
              </p>
              <div className="verbal-pass-grid">
                <RecordSheet notebook={notebook} record={pair.first} other={pair.changed ? pair.second : undefined} />
                <RecordSheet notebook={notebook} record={pair.second} other={pair.changed ? pair.first : undefined} />
              </div>
            </section>
          ))}
        </div>
      )}
      {hasUnmatched ? (
        <details className="verbal-pass-unmatched" open={matched.length === 0}>
          <summary>Other recorded responses ({onlyFirst.length + onlySecond.length})</summary>
          <div className="verbal-unmatched-body">
            <p>These responses have no unambiguous match in the other pass. Read each on its own.</p>
            <div className="verbal-pass-grid">
              <div>
                <h3>Pass 1</h3>
                {onlyFirst.length ? onlyFirst.map(record => {
                  const draft = drafts?.get(record.position);
                  return <RecordSheet key={record.position} notebook={notebook} record={record} busy={busy}
                    onPrepare={draft && onPrepareSameQuestion ? () => onPrepareSameQuestion(draft) : undefined} />;
                }) : <p>None without a match.</p>}
              </div>
              <div>
                <h3>Pass 2</h3>
                {onlySecond.length ? onlySecond.map(record => <RecordSheet key={record.position} notebook={notebook} record={record} />) : <p>No unmatched responses.</p>}
              </div>
            </div>
          </div>
        </details>
      ) : matched.length === 0 && (
        <div className="case-record-empty">
          <h3>No verbal responses recorded</h3>
          <p>{closed ? 'This witness had no spoken or formal statements recorded before filing.' : 'Ask the selected witness in Interview. Only real recorded responses appear here.'}</p>
        </div>
      )}
    </section>
  );
}
