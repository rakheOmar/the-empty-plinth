import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty';
import type { Notebook } from '@/types/game';

export interface LeadsViewProps {
  notebook: Notebook | null;
  busy: boolean;
  onSearch: (leadId: string) => void;
}

export function LeadsView({ notebook, busy, onSearch }: LeadsViewProps) {
  const rows = notebook?.leads ?? [];
  if (rows.length === 0) {
    return (
      <Empty className="archival-empty">
        <EmptyHeader>
          <EmptyDescription>
            No open leads remain. Review your interviews or report findings.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="row-list">
      {rows.map((lead) => (
        <div key={lead.id} className="list-row">
          <span className="list-row-text">{lead.title}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => onSearch(lead.id)}
          >
            Search
          </Button>
        </div>
      ))}
    </div>
  );
}
