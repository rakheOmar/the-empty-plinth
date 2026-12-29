import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
      <Card size="sm" className="archival-surface-card mb-4 ring-0" aria-label="Case progress">
        <CardContent className="p-1.5 flex flex-col gap-0.5">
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
        </CardContent>
      </Card>
      <div className="btn-row">
        <Button type="button" onClick={() => onNavigate('leads')}>
          Leads ({leadsCount})
        </Button>
        <Button type="button" variant="secondary" onClick={() => onNavigate('witness')}>
          Interview Arthur
        </Button>
      </div>
      {notebook && (
        <p className="view-meta desk-hint">
          {cardsCount} exhibits on file · click any object on the desk
        </p>
      )}
    </>
  );
}
