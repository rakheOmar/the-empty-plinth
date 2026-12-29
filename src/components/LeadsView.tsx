import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty';
import type { LeadDiscovery, Notebook } from '@/types/game';
import { TIMELINE_HINTS } from '@/lib/constants';
import {
  LEAD_GROUP_LABELS,
  LEAD_GROUP_MAP,
  LEAD_GROUP_ORDER,
  getLeadDisplayTitle,
  resolveLeadStatus,
} from '@/lib/lead-gates';
import { X } from '@/components/Icons';

export interface LeadsViewProps {
  notebook: Notebook | null;
  lastDiscovery: LeadDiscovery | null;
  busy: boolean;
  onSearch: (leadId: string) => void;
  onGateMistake: () => void;
  onDismissDiscovery: () => void;
  onOpenEvidence: (cardId: string) => void;
  onAttachAndInterview: (cardIds: string[]) => void;
}

export function LeadsView({
  notebook,
  lastDiscovery,
  busy,
  onSearch,
  onGateMistake,
  onDismissDiscovery,
  onOpenEvidence,
  onAttachAndInterview,
}: LeadsViewProps) {
  const [openGateId, setOpenGateId] = useState<string | null>(null);
  const [wrongMsg, setWrongMsg] = useState<Record<string, string>>({});

  const rows = notebook?.leads ?? [];
  const grouped = LEAD_GROUP_ORDER.map((group) => ({
    key: group,
    label: LEAD_GROUP_LABELS[group],
    items: rows.filter((lead) => (LEAD_GROUP_MAP[lead.id] ?? 'door') === group),
  })).filter((g) => g.items.length > 0);

  return (
    <>
      {lastDiscovery && lastDiscovery.cards.length > 0 && (
        <Card size="sm" className="archival-surface-card mb-3.5 ring-0 msg-enter" aria-live="polite">
          <CardHeader className="px-3.5 pt-3 pb-1.5 flex! flex-row! items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant="secondary" className="rounded-[5px] bg-[#e9e7df] text-[#171716]">
                Found
              </Badge>
              <CardTitle className="text-[13px] font-medium text-[#5f5e5a] truncate">
                {lastDiscovery.cards.length === 1
                  ? '1 new exhibit'
                  : `${lastDiscovery.cards.length} new exhibits`}
              </CardTitle>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label="Dismiss found exhibit"
              onClick={onDismissDiscovery}
            >
              <X size={13} weight="bold" aria-hidden="true" />
            </Button>
          </CardHeader>
          <CardContent className="px-3.5 pb-3.5 pt-0 flex flex-col gap-2.5">
            {lastDiscovery.cards.map((card) => {
              const hint = TIMELINE_HINTS[card.id];
              return (
                <div key={card.id} className="discovery-item">
                  <div className="discovery-title">{card.title}</div>
                  <p className="discovery-text">{card.text}</p>
                  {hint?.caveat && <p className="caveat">{hint.caveat}</p>}
                </div>
              );
            })}
            <div className="btn-row" style={{ marginTop: 2 }}>
              <Button
                type="button"
                size="sm"
                onClick={() => onOpenEvidence(lastDiscovery.cards[0].id)}
              >
                Open in Evidence
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onAttachAndInterview(lastDiscovery.cards.map((c) => c.id))}
              >
                Attach &amp; ask
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {rows.length === 0 ? (
        <Empty className="archival-empty">
          <EmptyHeader>
            <EmptyDescription>
              No open leads remain. Review your interviews or report findings.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="lead-groups">
          {grouped.map((group) => (
            <section key={group.key} className="lead-group" aria-label={group.label}>
              <h2 className="lead-group-title">{group.label}</h2>
              <div className="row-list">
                {group.items.map((lead) => {
                  const status = notebook
                    ? resolveLeadStatus(lead.id, notebook)
                    : { gate: null, bypassLabel: null };
                  const displayTitle = getLeadDisplayTitle(lead);
                  const isOpen = openGateId === lead.id && Boolean(status.gate);
                  const err = wrongMsg[lead.id];

                  return (
                    <div key={lead.id} className={isOpen ? 'lead-item expanded' : 'lead-item'}>
                      <div className="list-row lead-row">
                        <div className="lead-row-main">
                          <span className="list-row-text">{displayTitle}</span>
                          {status.bypassLabel && (
                            <Badge
                              variant="secondary"
                              className="lead-badge rounded-[5px] bg-[#eceae2] text-[#494845]"
                            >
                              {status.bypassLabel}
                            </Badge>
                          )}
                          {status.gate && (
                            <Badge
                              variant="secondary"
                              className="lead-badge rounded-[5px] bg-[#f1efe9] text-[#5f5e5a]"
                            >
                              Check first
                            </Badge>
                          )}
                        </div>
                        {status.gate ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setOpenGateId(isOpen ? null : lead.id);
                              setWrongMsg((prev) => ({ ...prev, [lead.id]: '' }));
                            }}
                          >
                            {isOpen ? 'Close' : 'Verify'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() => onSearch(lead.id)}
                          >
                            Search
                          </Button>
                        )}
                      </div>

                      {isOpen && status.gate && notebook && (
                        <div className="lead-gate-panel">
                          <p className="lead-gate-prompt">{status.gate.prompt}</p>
                          <div className="lead-gate-options">
                            {status.gate.options.map((opt) => (
                              <Button
                                key={opt.id}
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="lead-gate-option h-auto justify-start whitespace-normal text-left"
                                disabled={busy}
                                onClick={() => {
                                  if (status.gate!.validate(opt.id, notebook)) {
                                    setOpenGateId(null);
                                    setWrongMsg((prev) => ({ ...prev, [lead.id]: '' }));
                                    onSearch(lead.id);
                                  } else {
                                    setWrongMsg((prev) => ({
                                      ...prev,
                                      [lead.id]:
                                        'That does not match your collected record. Check Evidence and try again.',
                                    }));
                                    onGateMistake();
                                  }
                                }}
                              >
                                {opt.label}
                              </Button>
                            ))}
                          </div>
                          {err && (
                            <p className="lead-gate-error" role="alert">
                              {err}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
