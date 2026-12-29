import type { Notebook } from '@/types/game';

export interface TimelineViewProps {
  notebook: Notebook | null;
}

export function TimelineView({ notebook }: TimelineViewProps) {
  const items = notebook?.timeline ?? [];
  if (items.length === 0) {
    return (
      <div className="empty-state">
        Search leads to collect timestamped records.
      </div>
    );
  }

  return (
    <div>
      {items.map((item) => (
        <div key={item.id} className="tl-item">
          <span className="tl-time">{item.time}</span>
          <div>
            <div className="tl-title">{item.title}</div>
            <p className="tl-text">{item.text}</p>
            <p className="caveat">{item.caveat}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
