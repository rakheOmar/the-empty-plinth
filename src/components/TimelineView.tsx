import { Button } from '@/components/ui/button';
import { CaretRight, FileText } from '@phosphor-icons/react';
import type { Notebook, TimelineItem } from '@/types/game';
import { TIMELINE_HINTS } from '@/lib/constants';
import '@/styles/polish-records.css';

export interface TimelineViewProps {
  notebook: Notebook | null;
  closed?: boolean;
  onOpenLeads: () => void;
  onOpenEvidence: (cardId: string) => void;
}

const DAY_SECONDS = 24 * 60 * 60;
const PERIODS = ['Previous evening & overnight', 'This morning', 'Unspecified time'] as const;
type Period = (typeof PERIODS)[number];

function timelinePeriod(item: TimelineItem): Period {
  const chronology = TIMELINE_HINTS[item.id]?.chronology;
  if (chronology === undefined) return 'Unspecified time';
  return chronology < DAY_SECONDS ? 'Previous evening & overnight' : 'This morning';
}

export function TimelineView({ notebook, closed = Boolean(notebook?.filed), onOpenLeads, onOpenEvidence }: TimelineViewProps) {
  const collected = new Set(notebook?.cards.map(card => card.id) ?? []);
  const items = [...(notebook?.timeline ?? [])].sort((a, b) => (TIMELINE_HINTS[a.id]?.chronology ?? Infinity) - (TIMELINE_HINTS[b.id]?.chronology ?? Infinity));
  if (items.length === 0) {
    return (
      <section className="narrative-view narrative-timeline case-timeline" aria-label="Timeline">
        <div className="narrative-paper case-timeline-folio" aria-busy={!notebook}>
          <header className="case-record-heading">
            <h2>Chronological record</h2>
            {notebook && <span className="case-record-count">0 records</span>}
          </header>
          <div className="case-record-empty">
            <h3>{notebook ? 'No timestamped records yet' : 'Opening notebook…'}</h3>
            <p>{closed ? 'No timestamped records were collected before filing.' : notebook ? 'Search leads for records you can place in chronological order.' : 'Collected records will appear here.'}</p>
            {notebook && !closed && <Button type="button" variant="secondary" className="case-empty-action" onClick={onOpenLeads}>Check leads</Button>}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="narrative-view narrative-timeline case-timeline" aria-label="Timestamped records">
      <div className="narrative-paper case-timeline-folio">
        <header className="case-record-heading">
          <h2>Chronological record</h2>
          <span className="case-record-count">{items.length} {items.length === 1 ? 'record' : 'records'}</span>
        </header>
        {PERIODS.map((period, index) => {
          const group = items.filter((item) => timelinePeriod(item) === period);
          if (group.length === 0) return null;
          return (
            <section key={period} className="case-timeline-period" aria-labelledby={`timeline-period-${index}`}>
              <h3 id={`timeline-period-${index}`} className="case-timeline-period-heading">{period}</h3>
              <ol className="case-timeline-list">
                {group.map((item) => (
                  <li key={item.id} className="case-timeline-item">
                    <span className="case-timeline-time">{item.time}</span>
                    <div className="case-timeline-record">
                      <h4>{item.title}</h4>
                      <p>{item.text}</p>
                      {item.caveat && <p className="case-timeline-limit"><strong>Limit:</strong> {item.caveat}</p>}
                      {collected.has(item.id) && (
                        <Button type="button" variant="ghost" className="case-timeline-exhibit" aria-label={'Open exhibit: ' + item.title} onClick={() => onOpenEvidence(item.id)}>
                          <FileText size={15} aria-hidden="true" />
                          <span>Open exhibit</span>
                          <CaretRight size={13} aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </section>
  );
}
