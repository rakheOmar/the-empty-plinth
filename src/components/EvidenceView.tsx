import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Card as CaseCardView, CastId, Notebook } from '@/types/game';
import { CARD_CHARACTER, CAST_ROSTER, TIMELINE_HINTS } from '@/lib/constants';
import { Receipt, type ReceiptLine, type ReceiptMetaRow } from '@/components/ephemera/receipt';
import { RubberStamp } from '@/components/ephemera/rubber-stamp';
import { CaretRight } from '@/components/Icons';

export interface EvidenceViewProps {
  notebook: Notebook | null;
  selectedCard: string;
  onSelectCard: (cardId: string) => void;
  onViewCast: (castId: CastId) => void;
}

interface ReceiptSpec {
  title: string;
  subtitle: string;
  meta: ReceiptMetaRow[];
  lines: ReceiptLine[];
  footer?: string;
  barcode?: string;
  stamp?: { label: string; sub?: string; ink?: 'red' | 'ink' | 'slate' | 'green' };
}

const RECEIPT_SPECS: Record<string, ReceiptSpec> = {
  urn: {
    title: 'Receipt M-418',
    subtitle: 'Alderbrook Hall — Lobby coat rack',
    meta: [
      { label: 'Carrier', value: 'Tom (delivery)' },
      { label: 'Seal', value: 'Factory intact' },
    ],
    lines: [
      { label: 'Coffee urn carton (4.1 kg)', value: 'Double yellow tape' },
      { label: 'Label', value: 'Fragile-Top' },
    ],
    footer: 'Opened during inspection. Contains coffee urn.',
    barcode: 'M-418-URN',
    stamp: { label: 'Inspected', ink: 'ink' },
  },
  handoff: {
    title: 'Custody slip',
    subtitle: 'Single-item transfer acknowledgment',
    meta: [
      { label: 'Transferred', value: '17:40 — Kowalski' },
      { label: 'Acknowledged', value: '07:42 — M. Sato' },
    ],
    lines: [
      { label: 'Destination crate', value: 'Annex #11' },
      { label: 'Security tie', value: 'S-441' },
    ],
    footer: 'Retained copy on file with Hall Clerk.',
    barcode: 'S-441-11',
    stamp: { label: 'Signed', sub: '07:42', ink: 'ink' },
  },
  door: {
    title: 'West door log',
    subtitle: 'Access & annunciator record',
    meta: [
      { label: 'Badge #04 out', value: '18:42:00' },
      { label: 'Badge #04 in', value: '18:46:00' },
    ],
    lines: [
      { label: 'Door propped', value: '18:44:00–18:45:01' },
      { label: 'Override held', value: '18:44:02–18:45:01' },
    ],
    footer: 'Badge alone does not identify its bearer.',
    barcode: 'DOOR-04-W',
  },
  transfer: {
    title: 'Work order #47',
    subtitle: 'Facilities leak protocol carbon',
    meta: [
      { label: 'Cleared', value: '17:40 — Shelf B-2' },
      { label: 'Lead', value: 'D. Kowalski' },
    ],
    lines: [
      { label: 'Destination', value: 'Red-tagged Annex crate' },
      { label: 'Crate ID', value: 'Omitted on carbon' },
    ],
    footer: 'Precedes Arthur Bell’s 18:00 shift.',
    barcode: 'WO-0047',
  },
  'apprentice-key': {
    title: 'Key register',
    subtitle: 'Setup locker checkout',
    meta: [
      { label: 'Issued to', value: 'June Bell' },
      { label: 'Shift', value: 'Daytime setup only' },
    ],
    lines: [
      { label: 'Signed out', value: '18:34' },
      { label: 'Returned', value: '19:01' },
    ],
    footer: 'Cuff trim matches standard apprentice issue.',
    barcode: 'KEY-1834',
  },
  overnight: {
    title: 'Alarm & roster',
    subtitle: 'Overnight hall summary',
    meta: [
      { label: 'Armed window', value: '20:00–07:30' },
      { label: 'Triggers', value: 'None' },
    ],
    lines: [
      { label: 'Morning roster', value: 'Arrivals only' },
      { label: 'Interior moves', value: 'Not logged' },
    ],
    barcode: 'ALM-2000',
  },
};

function cardStamp(card: CaseCardView): { label: string; sub?: string; ink: 'red' | 'ink' | 'slate' | 'green' } | null {
  if (card.id === 'seal') return { label: 'Verified', sub: 'S-441', ink: 'ink' };
  if (card.id === 'correction') return { label: 'Private', sub: 'Personnel', ink: 'ink' };
  if (card.id === 'bulletin') return { label: 'Sent 08:16', ink: 'slate' };
  if (card.id === 'donor-letter') return { label: 'Conditional', ink: 'slate' };
  return null;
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
  const receipt = chosen ? RECEIPT_SPECS[chosen.id] : undefined;
  const stamp = chosen ? (receipt?.stamp ?? cardStamp(chosen)) : null;
  const hint = chosen ? TIMELINE_HINTS[chosen.id] : undefined;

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

      {chosen && receipt ? (
        <div key={chosen.id} className="relative mt-3 msg-enter">
          <Receipt
            title={receipt.title}
            subtitle={receipt.subtitle}
            meta={receipt.meta}
            lines={receipt.lines}
            footer={receipt.footer}
            barcode={receipt.barcode}
          />
          {stamp && (
            <div className="pointer-events-none absolute right-3 top-3">
              <RubberStamp size="sm" ink={stamp.ink} sub={stamp.sub} rotate={-7}>
                {stamp.label}
              </RubberStamp>
            </div>
          )}
          {hint?.caveat && <p className="caveat px-1 pt-2">{hint.caveat}</p>}
          {castObj && (
            <div className="btn-row" style={{ marginTop: 10 }}>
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
        </div>
      ) : chosen ? (
        <Card key={chosen.id} size="sm" className="relative archival-surface-card mt-2.5 ring-0 msg-enter">
          <CardHeader className="px-3.5 pt-3 pb-1 flex! flex-row! items-start justify-between gap-2 space-y-0">
            <CardTitle className="font-[family-name:var(--reading-font)] text-[17px] font-medium leading-[1.25] text-[#171716]">
              {chosen.title}
            </CardTitle>
            {stamp && (
              <RubberStamp size="sm" ink={stamp.ink} sub={stamp.sub} rotate={-6} className="shrink-0">
                {stamp.label}
              </RubberStamp>
            )}
          </CardHeader>
          <CardContent className="px-3.5 pb-3.5 pt-0">
            <p className="m-0 text-[13px] leading-[1.55] text-[#494845]">{chosen.text}</p>
            {hint?.caveat && <p className="caveat">{hint.caveat}</p>}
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
      ) : null}
    </>
  );
}
