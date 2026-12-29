import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Card as CaseCardView, CastId, Notebook } from '@/types/game';
import { isShareableExhibit } from '@/lib/evidence-access';
import { CARD_CHARACTER, CAST_ROSTER, TIMELINE_HINTS } from '@/lib/constants';
import { Receipt, type ReceiptLine, type ReceiptMetaRow } from '@/components/ephemera/receipt';
import { RubberStamp } from '@/components/ephemera/rubber-stamp';
import { CaretRight } from '@/components/Icons';
import { CaretDown, CaretLeft, ListBullets, FileText, Paperclip, Check, ChatCircleText } from '@phosphor-icons/react';

export interface EvidenceViewProps {
  notebook: Notebook | null;
  selectedCard: string;
  closed?: boolean;
  busy: boolean;
  pinned: readonly string[];
  onTogglePin: (cardId: string) => void;
  onAttachAndInterview: (cardId: string) => void;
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
  closed = Boolean(notebook?.filed),
  busy,
  pinned,
  onTogglePin,
  onAttachAndInterview,
  onSelectCard,
  onViewCast,
}: EvidenceViewProps) {
  const rows = notebook?.cards ?? [];
  const chosen = rows.find((card) => card.id === selectedCard) ?? rows[0];
  const ordinal = chosen ? rows.indexOf(chosen) + 1 : 0;
  const attached = Boolean(chosen && pinned.includes(chosen.id));
  const privateRecord = Boolean(chosen && !isShareableExhibit(notebook, chosen.id));
  const linked = chosen ? CARD_CHARACTER[chosen.id] : undefined;
  const castObj = linked ? CAST_ROSTER.find((member) => member.id === linked) : undefined;
  const receipt = chosen ? RECEIPT_SPECS[chosen.id] : undefined;
  const artifact = receipt ? ['door', 'overnight', 'apprentice-key'].includes(chosen!.id) ? 'log' : 'receipt' : 'record';
  const stamp = chosen ? (receipt?.stamp ?? cardStamp(chosen)) : null;
  const hint = chosen ? TIMELINE_HINTS[chosen.id] : undefined;
  const exhibitIndex = useRef<HTMLOListElement>(null);
  const registerTrigger = useRef<HTMLButtonElement>(null);
  const [browsing, setBrowsing] = useState(false);

  useEffect(() => {
    if (!browsing) return;
    const index = exhibitIndex.current;
    const selected = index?.querySelector('[aria-pressed="true"]');
    if (!index || !selected) return;
    const container = index.getBoundingClientRect();
    const row = selected.getBoundingClientRect();
    if (row.top < container.top) index.scrollTop -= container.top - row.top;
    else if (row.bottom > container.bottom) index.scrollTop += row.bottom - container.bottom;
  }, [browsing, chosen?.id, rows.length]);

  function selectFromRegister(cardId: string) {
    onSelectCard(cardId);
    setBrowsing(false);
    registerTrigger.current?.focus({ preventScroll: true });
  }

  return (
    <div className="investigation-view evidence-ledger">
      {chosen ? (
        <section className="exhibit-register" aria-label="Collected exhibits">
          <div className="exhibit-navigation">
            <Button
              ref={registerTrigger}
              type="button"
              variant="ghost"
              className="exhibit-register-trigger"
              aria-expanded={browsing}
              aria-label="Browse exhibit register"
              aria-controls="exhibit-register-list"
              onClick={() => setBrowsing(open => !open)}
            >
              <ListBullets size={18} weight="regular" aria-hidden="true" />
              <span>Register</span>
              <CaretDown size={14} weight="regular" aria-hidden="true" className="exhibit-register-caret" />
            </Button>
            <div className="exhibit-pager" aria-label="Exhibit pagination">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="exhibit-pager-button"
                disabled={ordinal <= 1}
                aria-label="Previous exhibit"
                onClick={() => onSelectCard(rows[ordinal - 2].id)}
              >
                <CaretLeft size={18} weight="regular" aria-hidden="true" />
              </Button>
              <span className="exhibit-page-number" aria-label={'Exhibit ' + ordinal + ' of ' + rows.length} aria-live="polite">
                <strong>{ordinal}</strong><span aria-hidden="true"> / {rows.length}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="exhibit-pager-button"
                disabled={ordinal >= rows.length}
                aria-label="Next exhibit"
                onClick={() => onSelectCard(rows[ordinal].id)}
              >
                <CaretRight size={18} weight="regular" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <div className="exhibit-register-drawer" id="exhibit-register-list" hidden={!browsing}>
            <ol className="exhibit-index" ref={exhibitIndex}>
              {rows.map((card, index) => (
                <li key={card.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="exhibit-index-row"
                    aria-pressed={chosen.id === card.id}
                    aria-controls="selected-exhibit"
                    onClick={() => selectFromRegister(card.id)}
                  >
                    <span className="exhibit-folio" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="exhibit-index-title">{card.title}</span>
                    <CaretRight size={14} weight="regular" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : (
        <div className="investigation-empty evidence-empty" role="status">
          <FileText size={22} weight="light" aria-hidden="true" />
          <div>
            <h2>{notebook ? 'No exhibits yet' : 'Preparing the register'}</h2>
            <p>{closed ? 'No exhibits were collected before filing.' : notebook ? 'Search open leads to collect your first exhibit.' : 'The case records are being prepared.'}</p>
          </div>
        </div>
      )}

      {chosen && (
        <article id="selected-exhibit" className="exhibit-document" data-artifact={artifact} key={chosen.id} aria-labelledby="exhibit-document-title">
          <span className="exhibit-paper-clip" aria-hidden="true" />
          <div className="exhibit-document-header">
            <div className="exhibit-document-title">
              <h2 id="exhibit-document-title">{chosen.title}</h2>
              <p className="exhibit-document-caption">Exhibit {String(ordinal).padStart(2, '0')}</p>
            </div>
            {stamp && (
              <RubberStamp size="sm" ink={stamp.ink} sub={stamp.sub} rotate={-5} animate={false}>
                {stamp.label}
              </RubberStamp>
            )}
          </div>

          {!closed && !privateRecord && (
            <div className="exhibit-action-strip" role="group" aria-label="Use selected exhibit">
              <Button
                type="button"
                variant="secondary"
                className="exhibit-attach-action"
                data-attached={attached || undefined}
                aria-pressed={attached}
                aria-label={`${attached ? 'Remove attached exhibit' : 'Attach exhibit'}: ${chosen.title}`}
                disabled={busy}
                onClick={() => onTogglePin(chosen.id)}
              >
                {attached ? <Check size={15} weight="bold" aria-hidden="true" /> : <Paperclip size={16} aria-hidden="true" />}
                <span>{attached ? 'Remove attached' : 'Attach exhibit'}</span>
              </Button>
              <Button
                type="button"
                className="exhibit-ask-action"
                aria-label={'Ask witness about this exhibit: ' + chosen.title}
                disabled={busy}
                onClick={() => onAttachAndInterview(chosen.id)}
              >
                <ChatCircleText size={16} aria-hidden="true" />
                <span>Ask witness about this</span>
              </Button>
            </div>
          )}

          {privateRecord && !closed && <p className="exhibit-private-action-note">Private personnel record. Retain it in the addendum rather than sharing it in an interview.</p>}

          {receipt && (
            <Receipt
              className="exhibit-artifact-receipt"
              title={receipt.title}
              subtitle={receipt.subtitle}
              meta={receipt.meta}
              lines={receipt.lines}
              footer={receipt.footer}
              barcode={receipt.barcode}
              print={false}
            />
          )}

          <div className={receipt ? 'exhibit-record exhibit-record-summary' : 'exhibit-record'}>
            {receipt && <h3>Record note</h3>}
            <p>{chosen.text}</p>
            {hint?.caveat && (
              <p className="exhibit-caveat"><strong>Limit of proof</strong> {hint.caveat}</p>
            )}
            {chosen.facts.length > 0 && (
              <div className="exhibit-facts">
                <h3>Recorded facts</h3>
                <ul>
                  {chosen.facts.map((fact) => <li key={fact}>{fact}</li>)}
                </ul>
              </div>
            )}
          </div>
          {castObj && (
            <Button
              type="button"
              variant="secondary"
              className="exhibit-person-button"
              onClick={() => onViewCast(castObj.id)}
            >
              View {castObj.name}
              <CaretRight size={13} aria-hidden="true" />
            </Button>
          )}
        </article>
      )}
    </div>
  );
}
