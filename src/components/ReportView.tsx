import { Checkbox } from '@/components/ui/checkbox';
import type { Notebook } from '@/types/game';

export interface ReportViewProps {
  notebook: Notebook | null;
  selectedFindings: string[];
  busy: boolean;
  onToggleFinding: (findingId: string) => void;
  onPreview: () => void;
  onRequestFile: () => void;
}

export function ReportView({
  notebook,
  selectedFindings,
  busy,
  onToggleFinding,
  onPreview,
  onRequestFile,
}: ReportViewProps) {
  const findings = notebook?.findings ?? [];
  const report = notebook?.report;
  const hasReportBody = Boolean(
    report && ((report.headline?.length ?? 0) > 0 || report.private_note),
  );

  return (
    <>
      <div className="row-list">
        {findings.map((finding) => {
          const checked = selectedFindings.includes(finding.id);
          const inputId = `finding-${finding.id}`;
          return (
            <label
              key={finding.id}
              htmlFor={inputId}
              className={finding.available ? 'check-row' : 'check-row check-row-disabled'}
            >
              <Checkbox
                id={inputId}
                checked={checked}
                disabled={!finding.available}
                onCheckedChange={() => onToggleFinding(finding.id)}
                className="mt-0.5"
              />
              <span>
                {finding.title}
                <span className="check-sub">{finding.status}</span>
              </span>
            </label>
          );
        })}
      </div>

      <div className="btn-row">
        <button
          type="button"
          className="btn-secondary"
          disabled={busy || !notebook}
          onClick={onPreview}
        >
          Preview
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={busy || selectedFindings.length === 0}
          onClick={onRequestFile}
        >
          File report
        </button>
      </div>

      {hasReportBody && report && (
        <article className="card">
          <div className="card-meta">
            <span>{report.filed ? 'Filed report' : 'Preview'}</span>
          </div>
          {(report.headline ?? []).map((line) => (
            <p key={line} style={{ marginBottom: 6 }}>
              {line}
            </p>
          ))}
          {report.private_note && <p className="caveat">{report.private_note}</p>}
        </article>
      )}
    </>
  );
}
