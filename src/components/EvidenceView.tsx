import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { CastId, Notebook } from '@/types/game';
import { CARD_CHARACTER, CAST_ROSTER } from '@/lib/constants';
import { CaretRight } from '@/components/Icons';

export interface EvidenceViewProps {
  notebook: Notebook | null;
  selectedCard: string;
  onSelectCard: (cardId: string) => void;
  onViewCast: (castId: CastId) => void;
}

export function EvidenceView({
  notebook,
  selectedCard,
  onSelectCard,
  onViewCast,
}: EvidenceViewProps) {
  const rows = notebook?.cards ?? [];
  const chosen = rows.find((c) => c.id === selectedCard) ?? rows[0];
  const linked = chosen ? CARD_CHARACTER[chosen.id] : undefined;
  const castObj = linked ? CAST_ROSTER.find((c) => c.id === linked) : undefined;

  return (
    <>
      <div className="row-list">
        {rows.map((card) => (
          <Button
            key={card.id}
            type="button"
            variant="ghost"
            className="list-row h-auto justify-between"
            aria-pressed={chosen?.id === card.id}
            onClick={() => onSelectCard(card.id)}
          >
            <span className="list-row-text whitespace-normal text-left">{card.title}</span>
            <CaretRight size={14} weight="regular" aria-hidden="true" />
          </Button>
        ))}
      </div>
      {chosen && (
        <Card size="sm" className="archival-surface-card mt-2.5 ring-0 msg-enter">
          <CardHeader className="px-3.5 pt-3 pb-1">
            <CardTitle className="font-[family-name:var(--reading-font)] text-[17px] font-medium leading-[1.25] text-[#171716]">
              {chosen.title}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-3.5 pb-3.5 pt-0">
            <p className="m-0 text-[13px] leading-[1.55] text-[#494845]">{chosen.text}</p>
            {chosen.facts.length > 0 && (
              <ul className="card-facts">
                {chosen.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            )}
            {castObj && (
              <div className="btn-row" style={{ marginTop: 12 }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onViewCast(castObj.id)}
                >
                  View {castObj.name}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
