import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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
        <Button
          type="button"
          variant="secondary"
          disabled={busy || !notebook}
          onClick={onPreview}
        >
          Preview
        </Button>
        <Button
          type="button"
          disabled={busy || selectedFindings.length === 0}
          onClick={onRequestFile}
        >
          File report
        </Button>
      </div>

      {hasReportBody && report && (
        <Card size="sm" className="archival-surface-card mt-2.5 ring-0 msg-enter">
          <CardHeader className="px-3.5 pt-3 pb-1">
            <Badge variant="secondary" className="archival-meta-badge">
              {report.filed ? 'Filed report' : 'Preview'}
            </Badge>
          </CardHeader>
          <CardContent className="px-3.5 pb-3.5 pt-0">
            {(report.headline ?? []).map((line) => (
              <p key={line} className="m-0 mb-1.5 text-[13px] leading-[1.55] text-[#494845]">
                {line}
              </p>
            ))}
            {report.private_note && <p className="caveat">{report.private_note}</p>}
          </CardContent>
        </Card>
      )}
    </>
  );
}
