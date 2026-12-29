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
          <button
            key={card.id}
            type="button"
            className="list-row"
            aria-pressed={chosen?.id === card.id}
            onClick={() => onSelectCard(card.id)}
          >
            <span className="list-row-text">{card.title}</span>
            <CaretRight size={14} weight="regular" aria-hidden="true" />
          </button>
        ))}
      </div>
      {chosen && (
        <article className="card">
          <h3>{chosen.title}</h3>
          <p>{chosen.text}</p>
          {chosen.facts.length > 0 && (
            <ul className="card-facts">
              {chosen.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          )}
          {castObj && (
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => onViewCast(castObj.id)}
              >
                View {castObj.name}
              </button>
            </div>
          )}
        </article>
      )}
    </>
  );
}
