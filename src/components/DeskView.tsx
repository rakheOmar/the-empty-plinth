import type { NavRoute, Notebook } from '@/types/game';
import { FINDING_LABELS } from '@/lib/constants';
import { Check } from '@/components/Icons';

export interface DeskViewProps {
  notebook: Notebook | null;
  onNavigate: (route: NavRoute) => void;
}

export function DeskView({ notebook, onNavigate }: DeskViewProps) {
  const findings = (notebook?.findings ?? []).filter((f) => f.id !== 'public-june');
  const cardsCount = notebook ? notebook.cards.length : '—';
  const leadsCount = notebook ? notebook.leads.length : '—';

  return (
    <>
      <p className="opening-copy">{notebook?.opening ?? 'Loading case file…'}</p>
      <div className="desk-checklist" aria-label="Case progress">
        {findings.length > 0 ? (
          findings.map((f) => {
            const done = Boolean(f.available);
            const label = FINDING_LABELS[f.id] ?? f.id;
            return (
              <div key={f.id} className={done ? 'check-item done' : 'check-item'}>
                <span className="check-ring" aria-hidden="true">
                  {done && <Check size={10} weight="bold" aria-hidden="true" />}
                </span>
                <span>{label}</span>
                <span className="check-status">{done ? 'Verified' : 'Open'}</span>
              </div>
            );
          })
        ) : (
          <div className="check-item">
            <span className="check-ring" aria-hidden="true" />
            <span>Opening notebook…</span>
          </div>
        )}
      </div>
      <div className="btn-row">
        <button type="button" className="btn-primary" onClick={() => onNavigate('leads')}>
          Leads ({leadsCount})
        </button>
        <button type="button" className="btn-secondary" onClick={() => onNavigate('witness')}>
          Interview Arthur
        </button>
      </div>
      {notebook && (
        <p className="view-meta desk-hint">
          {cardsCount} exhibits on file · click any object on the desk
        </p>
      )}
    </>
  );
}
