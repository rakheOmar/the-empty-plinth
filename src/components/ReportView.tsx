import { useLayoutEffect, useRef, type Ref } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { CaretRight, Check, Lock } from '@/components/Icons';
import { FINDING_LABELS, TIMELINE_HINTS } from '@/lib/constants';
import { reportProofExhibits } from '@/lib/report-proof';
import type { Card, Notebook, Report } from '@/types/game';
import type { ReportDraft } from '@/state/game-machine';
import '@/styles/polish-records.css';

export interface ReportViewProps {
  notebook: Notebook | null;
  selectedFindings: string[];
  archivedReport: Report | null;
  draftReport?: ReportDraft | null;
  onToggleFinding: (findingId: string) => void;
  onOpenEvidence?: (cardId: string) => void;
  onStartNewCase?: () => void;
  newCaseDisabled?: boolean;
}

function custodyChronology(notebook: Notebook | null, report: Report) {
  if (!report.filed) return null;
  const ids = reportProofExhibits(notebook, report, 'custody').map(card => card.id);
  if (!ids.includes('handoff') || !ids.includes('bulletin')) return null;
  const acknowledgment = TIMELINE_HINTS.handoff.time;
  const [drafted, sent] = TIMELINE_HINTS.bulletin.time.split(' → ');
  const minutes = (clock: string | undefined) => {
    const match = /^(\d{2}):(\d{2})$/.exec(clock ?? '');
    return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  };
  const gap = minutes(sent) - minutes(acknowledgment);
  if (!(minutes(drafted) > minutes(acknowledgment) && minutes(sent) > minutes(drafted) && gap > 0)) return null;
  return { acknowledgment, drafted, sent, gap };
}

function CaseCloseout({ report, notebook, onStartNewCase, newCaseDisabled }: { report: Report; notebook: Notebook | null; onStartNewCase?: () => void; newCaseDisabled?: boolean }) {
  const published = new Set((report.headline ?? []).flatMap(line => {
    const match = /^([^ ]+) \[[^\]]+\] — /u.exec(line);
    return match && Object.hasOwn(FINDING_LABELS, match[1]) ? [match[1]] : [];
  }));
  const remainingCore = [...new Set((report.open ?? []).filter(id => id !== 'public-june' && Object.hasOwn(FINDING_LABELS, id) && !published.has(id)))];
  const recovered = published.has('recovery');
  const chronology = custodyChronology(notebook, report);
  const privateRecord = Boolean(report.private_note);
  const optionalUnfiled = !privateRecord && !published.has('public-june') && (report.available ?? []).includes('public-june');
  const consequences = [
    recovered ? 'The clerk can bring the sealed capsule to the ceremony under the approved running order.' : '',
    published.has('door') ? 'The side-door discrepancy goes on record separate from the missing capsule.' : '',
    published.has('custody') && !chronology ? 'The signed acknowledgment and later bulletin are now part of the official record.' : '',
    published.has('motive') ? 'The evidence supports a possible financial motive, not a proved funding ultimatum.' : '',
    published.has('public-june') ? 'The corroborated panel identification is part of the filed record.' : '',
  ].filter(Boolean);
  return (
    <section className="case-closeout" aria-label="Filed case outcome">
      <div className="case-closeout-mark" aria-hidden="true"><Check size={19} weight="fill" /></div>
      <span className="case-closeout-label">Filed · Case closed</span>
      <h2>{recovered ? 'Capsule recovery on record' : 'Your findings are on record'}</h2>
      <p>{recovered
        ? 'Mara has filed the verified recovery of TC-1976. Its custody tie was intact.'
        : 'Mara filed what holds up on paper. Everything else stays out of the public record.'}</p>
      {chronology && <section className="case-closeout-reveal" aria-label="Custody chronology">
        <h3>The signature came first.</h3>
        <ol>
          <li><time dateTime={chronology.acknowledgment}>{chronology.acknowledgment}</time><span>Custody acknowledged</span></li>
          <li><time dateTime={chronology.drafted}>{chronology.drafted}</time><span>Bulletin drafted blaming Arthur’s shift</span></li>
          <li><time dateTime={chronology.sent}>{chronology.sent}</time><span>Bulletin sent</span></li>
        </ol>
        <p>{chronology.gap} minutes from signature to public claim.</p>
      </section>}
      {consequences.length > 0 && <p className="case-closeout-consequences">{consequences.join(' ')}</p>}
      {published.size > 0 && <p className="case-closeout-count">
        <strong>{published.size}</strong> {published.size === 1 ? 'finding' : 'findings'} filed
        {remainingCore.length > 0 && <> · <strong>{remainingCore.length}</strong> core {remainingCore.length === 1 ? 'finding' : 'findings'} not filed</>}
        {optionalUnfiled && <> · <strong>1</strong> optional finding not filed</>}
      </p>}
      {privateRecord && <p className="case-closeout-private"><Lock size={15} aria-hidden="true" /> The confidentiality promise remains in force. The signed correction stays in the private personnel record.</p>}
      <p>Case closed. Exhibits and testimony stay readable, but filed findings are final.</p>
      {onStartNewCase && <Button type="button" variant="secondary" disabled={newCaseDisabled} onClick={onStartNewCase}>Start new investigation <CaretRight size={15} aria-hidden="true" /></Button>}
    </section>
  );
}

function SupportingExhibits({ cards, onOpenEvidence }: { cards: Card[]; onOpenEvidence?: (id: string) => void }) {
  if (!cards.length) return null;
  const exhibit = (card: Card) => onOpenEvidence ? (
    <button key={card.id} type="button" className="case-proof-link" onClick={() => onOpenEvidence(card.id)} aria-label={`Open supporting exhibit: ${card.title}`}>
      <span>{card.title}</span><CaretRight size={12} aria-hidden="true" />
    </button>
  ) : <span key={card.id} className="case-proof-title">{card.title}</span>;
  const primary = cards.slice(0, 2), extra = cards.slice(2);
  return (
    <div className="case-proof-citations">
      <span className="case-proof-label">Supporting exhibits · {cards.length}</span>
      <div className="case-proof-links">{primary.map(exhibit)}</div>
      {extra.length > 0 && <details className="case-proof-more">
        <summary><CaretRight size={12} aria-hidden="true" /> {extra.length} more supporting {extra.length === 1 ? 'exhibit' : 'exhibits'}</summary>
        <div className="case-proof-links">{extra.map(exhibit)}</div>
      </details>}
    </div>
  );
}

function ReportEntry({ line, report, notebook, onOpenEvidence }: { line: string; report: Report; notebook: Notebook | null; onOpenEvidence?: (id: string) => void }) {
  const finding = /^([^ ]+) \[([^\]]+)\] — (.+)$/s.exec(line);
  if (finding) {
    const [, id, proof, text] = finding;
    return (
      <li className="case-report-entry">
        <div className="case-report-entry-meta">
          <span>{FINDING_LABELS[id] ?? id}</span>
          <span>{proof}</span>
        </div>
        <p>{text}</p>
        <SupportingExhibits cards={reportProofExhibits(notebook, report, id)} onOpenEvidence={onOpenEvidence} />
      </li>
    );
  }
  const signed = line.startsWith('Signed admission: ');
  return (
    <li className="case-report-entry">
      {signed && <div className="case-report-entry-meta"><span><Check size={13} aria-hidden="true" /> Signed admission</span></div>}
      <p>{signed ? line.slice('Signed admission: '.length) : line}</p>
    </li>
  );
}

function ReportDocument({ report, notebook, onOpenEvidence, previewHeadingRef }: { report: Report; notebook: Notebook | null; onOpenEvidence?: (id: string) => void; previewHeadingRef?: Ref<HTMLHeadingElement> }) {
  const heading = report.filed ? 'Official record' : 'Last draft preview';
  return (
    <article className="narrative-paper case-report-document" aria-label={heading}>
      <header className="case-document-masthead">
        <p className="case-document-office">Alderbrook Civic Hall</p>
        <h2 ref={previewHeadingRef} tabIndex={previewHeadingRef ? -1 : undefined}>{heading}</h2>
        <div className="case-document-status" data-filed={Boolean(report.filed)}>
          {report.filed && <Check size={14} aria-hidden="true" />}
          {report.filed ? 'Filed public report' : 'Draft — not filed'}
        </div>
      </header>
      <ol className="case-report-entries">
        {(report.headline ?? []).map((line, index) => (
          <ReportEntry key={`${index}-${line}`} line={line} report={report} notebook={notebook} onOpenEvidence={onOpenEvidence} />
        ))}
      </ol>
      {report.private_note && (
        <section className="case-private-addendum" aria-label="Private addendum">
          <header><Lock size={16} aria-hidden="true" /><h3>Private addendum</h3></header>
          <p>{report.private_note}</p>
        </section>
      )}
    </article>
  );
}

export function focusFreshReportPreview(previous: ReportDraft | null, draft: ReportDraft | null, heading: HTMLElement | null) {
  if (!draft || draft.report.filed || draft === previous || !heading || heading.closest('[inert]')) return;
  const panel = heading.closest<HTMLElement>('#panel');
  if (!panel || panel.clientHeight === 0) return;
  if (typeof heading.scrollIntoView === 'function') heading.scrollIntoView({ block: 'start' });
  else panel.scrollTop = 0;
  heading.focus({ preventScroll: true });
}

export function ReportView({
  notebook,
  selectedFindings,
  archivedReport,
  draftReport = null,
  onToggleFinding,
  onOpenEvidence,
  onStartNewCase,
  newCaseDisabled,
}: ReportViewProps) {
  const findings = notebook?.findings ?? [];
  const available = findings.filter((finding) => finding.available && !finding.blocked);
  const unavailable = findings.filter((finding) => !finding.available || finding.blocked);
  const selectedCount = available.filter((finding) => selectedFindings.includes(finding.id)).length;
  const hasOptionalIdentification = findings.some(finding => finding.id === 'public-june');
  // A validated filed snapshot is the final document, never a regenerated draft.
  const report = archivedReport?.filed ? archivedReport : notebook?.report;
  const closed = Boolean(report?.filed || notebook?.filed);
  const recoveryProofGap = !closed && notebook !== null &&
    unavailable.some(finding => finding.id === 'recovery' && !finding.blocked) &&
    ['handoff', 'seal'].every(id => notebook.cards.some(card => card.id === id)) &&
    !notebook.cards.some(card => card.id === 'transfer') &&
    notebook.leads.some(lead => lead.id === 'maintenance');
  const preview = !closed && notebook && draftReport && !draftReport.report.filed && draftReport.findings.length > 0 &&
    draftReport.findings.length === selectedFindings.length &&
    draftReport.findings.every(id => selectedFindings.includes(id) && available.some(finding => finding.id === id))
    ? draftReport.report : null;
  const hasReportBody = Boolean(preview && ((preview.headline?.length ?? 0) > 0 || preview.private_note));

  const previewHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousDraft = useRef(draftReport);
  useLayoutEffect(() => {
    const previous = previousDraft.current;
    previousDraft.current = draftReport;
    focusFreshReportPreview(previous, draftReport, hasReportBody ? previewHeadingRef.current : null);
  }, [draftReport, hasReportBody]);

  if (closed) {
    return (
      <section className="narrative-view narrative-report case-report" aria-label="Filed public report">
        {report?.filed ? <>
          <CaseCloseout report={report} notebook={notebook} onStartNewCase={onStartNewCase} newCaseDisabled={newCaseDisabled} />
          <ReportDocument report={report} notebook={notebook} onOpenEvidence={onOpenEvidence} />
        </> : <div className="case-report-no-findings" role="status">Case closed, but the filed report isn’t ready to view yet.</div>}
      </section>
    );
  }
  return (
    <section className="narrative-view narrative-report case-report" aria-label="Public report findings and document">
      {!hasReportBody && notebook?.report?.private_note && (
        <section className="case-private-addendum" aria-label="Private addendum">
          <header><Lock size={16} aria-hidden="true" /><h3>Private addendum (not public)</h3></header>
          <p>{notebook.report.private_note}</p>
        </section>
      )}

      <section className="narrative-paper case-report-index" aria-labelledby="case-findings-heading" aria-busy={!notebook}>
        <header className="case-record-heading case-findings-heading">
          <h2 id="case-findings-heading">Findings for publication</h2>
          {available.length > 0 && <span className="case-record-count" role="status">{`${selectedCount} of ${available.length} selected`}</span>}
        </header>
        {hasOptionalIdentification && <p className="case-record-empty-copy case-report-scope-note">The Desk tracks {findings.length - 1} core findings. One additional identification is optional, if independently supported. File only what you can prove.</p>}
        {available.length > 0 && !hasReportBody && <p className="case-record-empty-copy">Pick the findings you want to include, then hit Preview before filing.</p>}
        {!notebook ? (
          <p className="case-record-empty-copy" role="status">Opening notebook…</p>
        ) : available.length > 0 ? (
          <fieldset className="case-findings-fieldset">
            <legend className="sr-only">Available findings</legend>
            {available.map((finding) => {
              const checked = selectedFindings.includes(finding.id);
              const inputId = `finding-${finding.id}`;
              return (
                <label key={finding.id} htmlFor={inputId} className="case-finding-choice" data-selected={checked}>
                  <Checkbox
                    id={inputId}
                    checked={checked}
                    aria-labelledby={`${inputId}-title`}
                    aria-describedby={`${inputId}-proof`}
                    onCheckedChange={() => onToggleFinding(finding.id)}
                  />
                  <span className="case-finding-text">
                    <span id={`${inputId}-title`} className="case-finding-title">{finding.title}</span>
                    <span id={`${inputId}-proof`} className="case-finding-proof">{finding.status}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
        ) : (
          <div className="case-report-no-findings">
            <p>Nothing ready to file yet.</p>
            <span>Search open leads to build proof for a finding.</span>
          </div>
        )}
        {unavailable.length > 0 && (
          <details className="case-unavailable-findings" open={available.length === 0 || recoveryProofGap}>
            <summary>
              <CaretRight size={14} aria-hidden="true" />
              <span>Unavailable findings</span>
              <span className="case-record-count">{unavailable.length}</span>
            </summary>
            <ul>
              {unavailable.map((finding) => (
                <li key={finding.id} className="case-unavailable-row" data-protected={finding.blocked}>
                  <span>{FINDING_LABELS[finding.id] ?? 'Unverified finding'}</span>
                  <span className="case-finding-status">
                    {finding.blocked && <Lock size={13} aria-hidden="true" />}
                    {finding.status}
                  </span>
                  {recoveryProofGap && finding.id === 'recovery' && (
                    <p className="case-finding-gap">Location and security tie checked. Follow the leak to the work-order board in Leads for an independent record of the transfer.</p>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {hasReportBody && preview && <ReportDocument report={preview} notebook={notebook} onOpenEvidence={onOpenEvidence} previewHeadingRef={previewHeadingRef} />}
    </section>
  );
}

export function ReportActions({
  busy,
  closed = false,
  hasNotebook,
  hasSelection,
  onPreview,
  onRequestFile,
}: {
  busy: boolean;
  closed?: boolean;
  hasNotebook: boolean;
  hasSelection: boolean;
  onPreview: () => void;
  onRequestFile: () => void;
}) {
  if (closed) return null;
  return (
    <div className="report-actions-dock case-report-actions" role="region" aria-label="Report actions">
      <Button type="button" variant="secondary" disabled={busy || !hasNotebook || !hasSelection} onClick={onPreview}>
        Preview
      </Button>
      <Button type="button" disabled={busy || !hasNotebook || !hasSelection} onClick={onRequestFile}>
        File &amp; close
      </Button>
    </div>
  );
}
