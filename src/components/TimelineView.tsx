import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty';
import { Separator } from '@/components/ui/separator';
import type { Notebook } from '@/types/game';

export interface TimelineViewProps {
  notebook: Notebook | null;
}

export function TimelineView({ notebook }: TimelineViewProps) {
  const items = notebook?.timeline ?? [];
  if (items.length === 0) {
    return (
      <Empty className="archival-empty">
        <EmptyHeader>
          <EmptyDescription>
            Search leads to collect timestamped records.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div>
      {items.map((item, idx) => (
        <div key={item.id}>
          {idx > 0 && <Separator className="bg-[rgb(0_0_0/0.085)]" />}
          <div className="tl-item">
            <span className="tl-time">{item.time}</span>
            <div>
              <div className="tl-title">{item.title}</div>
              <p className="tl-text">{item.text}</p>
              <p className="caveat">{item.caveat}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
