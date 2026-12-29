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
      <div className="empty-state">
        No open leads remain. Review your interviews or report findings.
      </div>
    );
  }

  return (
    <div className="row-list">
      {rows.map((lead) => (
        <div key={lead.id} className="list-row">
          <span className="list-row-text">{lead.title}</span>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={busy}
            onClick={() => onSearch(lead.id)}
          >
            Search
          </button>
        </div>
      ))}
    </div>
  );
}
