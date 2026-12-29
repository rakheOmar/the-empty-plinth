import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { CaretRight, Check, Lock } from '@/components/Icons';
import { FINDING_LABELS } from '@/lib/constants';
import type { Notebook, Report } from '@/types/game';
import '@/styles/polish-records.css';

export interface ReportViewProps {
  notebook: Notebook | null;
  selectedFindings: string[];
  archivedReport: Report | null;
  onToggleFinding: (findingId: string) => void;
}

function ReportEntry({ line }: { line: string }) {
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

function ReportDocument({ report, historical = false }: { report: Report; historical?: boolean }) {
  const heading = historical ? 'Historical filed record' : report.filed ? 'Official record' : 'Last draft preview';
  return (
    <article className="narrative-paper case-report-document" aria-label={heading}>
      <header className="case-document-masthead">
        <p className="case-document-office">Alderbrook Civic Hall</p>
        <h2>{heading}</h2>
        <div className="case-document-status" data-filed={Boolean(report.filed)}>
          {report.filed && <Check size={14} aria-hidden="true" />}
          {report.filed ? 'Filed public report' : 'Draft — not filed'}
        </div>
      </header>
      <ol className="case-report-entries">
        {(report.headline ?? []).map((line, index) => (
          <ReportEntry key={`${index}-${line}`} line={line} />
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

export function ReportView({
  notebook,
  selectedFindings,
  archivedReport,
  onToggleFinding,
}: ReportViewProps) {
  const findings = notebook?.findings ?? [];
  const available = findings.filter((finding) => finding.available);
  const unavailable = findings.filter((finding) => !finding.available);
  const selectedCount = available.filter((finding) => selectedFindings.includes(finding.id)).length;
  const report = notebook?.report;
  const hasReportBody = Boolean(
    report && ((report.headline?.length ?? 0) > 0 || report.private_note),
  );

  return (
    <section className="narrative-view narrative-report case-report" aria-label="Public report findings and document">
      {hasReportBody && report && <ReportDocument report={report} />}

      <section className="narrative-paper case-report-index" aria-labelledby="case-findings-heading" aria-busy={!notebook}>
        <header className="case-record-heading case-findings-heading">
          <h2 id="case-findings-heading">Findings for publication</h2>
          {available.length > 0 && <span className="case-record-count" role="status">{`${selectedCount} of ${available.length} selected`}</span>}
        </header>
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
            <p>No findings are ready to file.</p>
            <span>Collect supporting evidence to make findings available.</span>
          </div>
        )}
        {unavailable.length > 0 && (
          <details className="case-unavailable-findings" open={available.length === 0}>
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
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {archivedReport?.filed && !report?.filed && (
        <details className="narrative-paper narrative-report-archive case-report-archive">
          <summary><CaretRight size={14} aria-hidden="true" /> Archived filed report</summary>
          <p className="narrative-folio-note">Historical record before the latest updates. This is not the current draft.</p>
          <ReportDocument report={archivedReport} historical />
        </details>
      )}
    </section>
  );
}

export function ReportActions({
  busy,
  hasNotebook,
  hasSelection,
  onPreview,
  onRequestFile,
}: {
  busy: boolean;
  hasNotebook: boolean;
  hasSelection: boolean;
  onPreview: () => void;
  onRequestFile: () => void;
}) {
  return (
    <div className="report-actions-dock case-report-actions" role="group" aria-label="Report actions">
      <Button type="button" variant="secondary" disabled={busy || !hasNotebook} onClick={onPreview}>
        Preview
      </Button>
      <Button type="button" disabled={busy || !hasNotebook || !hasSelection} onClick={onRequestFile}>
        File report
      </Button>
    </div>
  );
}
