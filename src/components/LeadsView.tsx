import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { LeadDiscovery, Notebook, ReferralPassCue } from '@/types/game';
import { FIRST_LEAD_ID, FIRST_LEAD_SEARCH_ID, TIMELINE_HINTS, WITNESS_NAME } from '@/lib/constants';
import { shouldGuideFirstSearch } from '@/lib/investigation-guidance';
import { getReferralPassCue } from '@/lib/witness-referrals';
import {
  collectedGateSources,
  LEAD_GROUP_LABELS,
  LEAD_GROUP_MAP,
  LEAD_GROUP_ORDER,
  getLeadDisplayTitle,
  resolveLeadStatus,
  type LeadGate,
} from '@/lib/lead-gates';
import { Lock, X } from '@/components/Icons';
import { MagnifyingGlass, CaretRight, FolderOpen, FolderSimple, FileText } from '@phosphor-icons/react';
import { RubberStamp } from '@/components/ephemera/rubber-stamp';

export interface LeadsViewProps {
  notebook: Notebook | null;
  closed?: boolean;
  lastDiscovery: LeadDiscovery | null;
  busy: boolean;
  canPrepareWhileInterviewing?: boolean;
  onSearch: (leadId: string) => void;
  onGateMistake: () => void;
  onDismissDiscovery: () => void;
  onOpenEvidence: (cardId: string) => void;
  onAttachAndInterview: (cardIds: string[]) => void;
  onReviewReferralPass?: (discovery: LeadDiscovery, cue: ReferralPassCue) => void;
}

export function LeadsView({
  notebook,
  closed = Boolean(notebook?.filed),
  lastDiscovery,
  busy,
  canPrepareWhileInterviewing = false,
  onSearch,
  onGateMistake,
  onDismissDiscovery,
  onOpenEvidence,
  onAttachAndInterview,
  onReviewReferralPass,
}: LeadsViewProps) {
  const [openGateId, setOpenGateId] = useState<string | null>(null);
  const [tentativeOption, setTentativeOption] = useState<string | null>(null);
  const [wrongOption, setWrongOption] = useState<string | null>(null);
  const [reviewSources, setReviewSources] = useState(false);
  const [searchingLead, setSearchingLead] = useState<string | null>(null);
  const discoveryRef = useRef<HTMLElement>(null);
  const previousDiscovery = useRef(lastDiscovery);

  const rows = notebook?.leads ?? [];
  const firstSearch = !lastDiscovery && shouldGuideFirstSearch(notebook);
  const preparing = busy && canPrepareWhileInterviewing && !closed;
  const passCue = closed || !onReviewReferralPass ? null : getReferralPassCue(notebook, lastDiscovery);
  const cueName = passCue ? WITNESS_NAME[passCue.witnessId].split(' ')[0] : null;
  const grouped = LEAD_GROUP_ORDER.map((group) => ({
    key: group,
    label: LEAD_GROUP_LABELS[group],
    items: rows.filter((lead) => (LEAD_GROUP_MAP[lead.id] ?? 'door') === group),
  })).filter((g) => g.items.length > 0);

  useEffect(() => {
    if (!busy) setSearchingLead(null);
  }, [busy]);

  useEffect(() => {
    if (lastDiscovery && lastDiscovery !== previousDiscovery.current && lastDiscovery.cards.length > 0) {
      discoveryRef.current?.focus({ preventScroll: true });
      discoveryRef.current?.scrollIntoView({ block: 'start' });
    }
    previousDiscovery.current = lastDiscovery;
  }, [lastDiscovery]);

  function searchLead(leadId: string) {
    if (busy || closed) return;
    setSearchingLead(leadId);
    onSearch(leadId);
  }

  useEffect(() => {
    if (!openGateId || !notebook) return;
    if (closed || !notebook.leads.some(lead => lead.id === openGateId) || !resolveLeadStatus(openGateId, notebook).gate) {
      setOpenGateId(null);
      setTentativeOption(null);
      setWrongOption(null);
      setReviewSources(false);
    }
  }, [openGateId, notebook, closed]);

  function submitGate(leadId: string, optionId: string, gate: LeadGate) {
    if (busy || closed || !notebook) return;
    setTentativeOption(null);
    if (gate.validate(optionId, notebook)) {
      setOpenGateId(null);
      setWrongOption(null);
      searchLead(leadId);
    } else {
      setWrongOption(optionId);
      setReviewSources(true);
      onGateMistake();
    }
  }

  if (closed) {
    return (
      <div className="investigation-view lead-register">
        <div className="investigation-empty leads-empty">
          <Lock size={22} aria-hidden="true" />
          <div><h2>Case closed</h2><p>Collected exhibits remain in Evidence. Leads cannot be pursued after filing.</p></div>
        </div>
        {rows.length > 0 && (
          <div className="lead-groups" aria-label="Unpursued leads at filing">
            <p className="lead-progress-explainer">{rows.length} {rows.length === 1 ? 'lead remained' : 'leads remained'} open at filing.</p>
            {grouped.map((group) => (
              <section key={group.key} className="lead-register-group" aria-label={group.label}>
                <div className="ledger-heading lead-folder-heading"><h2>{group.label}</h2></div>
                <ul className="lead-register-list">
                  {group.items.map((lead) => <li key={lead.id} className="lead-register-item"><div className="lead-register-row"><span className="lead-register-title col-span-full">{getLeadDisplayTitle(lead)}</span></div></li>)}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="investigation-view lead-register">
      {lastDiscovery && lastDiscovery.cards.length > 0 && (
        <section className="discovery-slip" key={lastDiscovery.leadId + lastDiscovery.cards.map(card => card.id).join(',')} ref={discoveryRef} tabIndex={-1} aria-live="polite" aria-label="New exhibits">
          <div className="discovery-slip-head">
            <div>
              <h2 className="discovery-title">{lastDiscovery.cards.length === 1 ? '1 new exhibit' : lastDiscovery.cards.length + ' new exhibits'}</h2>
            </div>
            <RubberStamp className="discovery-found-stamp" ink="green" size="sm" rotate={-8}>Found</RubberStamp>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="discovery-dismiss"
              aria-label="Dismiss found exhibit"
              onClick={onDismissDiscovery}
            >
              <X size={15} weight="regular" aria-hidden="true" />
            </Button>
          </div>
          {lastDiscovery.leadId === FIRST_LEAD_ID && lastDiscovery.cards.length > 1 && (
            <p className="lead-progress-explainer">
              Read the records below. A <strong>Limit of proof</strong> note tells you what a record can’t establish. Then follow another lead.
            </p>
          )}
          {lastDiscovery.cards.length > 1 && (
            <div className="discovery-quick-links" role="group" aria-label="Open newly found exhibits">
              {lastDiscovery.cards.map((card) => (
                <Button key={card.id} type="button" variant="ghost" className="discovery-record-link" onClick={() => onOpenEvidence(card.id)} aria-label={'Open exhibit: ' + card.title}>
                  <span>{card.title}</span><CaretRight size={15} aria-hidden="true" />
                </Button>
              ))}
            </div>
          )}
          <details className="discovery-details" open={lastDiscovery.cards.length === 1}>
            <summary><span>{lastDiscovery.cards.length === 1 ? lastDiscovery.cards[0].title : 'Review all ' + lastDiscovery.cards.length + ' records'}</span><CaretRight size={15} aria-hidden="true" /></summary>
            <div className="discovery-records">
              {lastDiscovery.cards.map((card) => {
                const hint = TIMELINE_HINTS[card.id];
                return (
                  <div key={card.id} className="discovery-record">
                    {lastDiscovery.cards.length > 1 && (
                      <h3>{card.title}</h3>
                    )}
                    <p>{card.text}</p>
                    {hint?.caveat && <p className="exhibit-caveat"><strong>Limit of proof</strong> {hint.caveat}</p>}
                  </div>
                );
              })}
            </div>
          </details>
          <div className="investigation-actions">
            {lastDiscovery.cards.length === 1 && (
              <Button type="button" onClick={() => onOpenEvidence(lastDiscovery.cards[0].id)}>
                Open in Evidence
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => onAttachAndInterview(lastDiscovery.cards.map((card) => card.id))}
            >
              Add exhibits &amp; ask
            </Button>
          </div>
          <p className="discovery-attachment-note">Adds these exhibits to your existing attachments. Your question is kept; nothing is sent yet.</p>
          {passCue && cueName && (
            <div className="discovery-pass-cue">
              <p>{cueName}’s earlier answer pointed you here. You can revisit that question with the new exhibit{lastDiscovery.cards.length === 1 ? '' : 's'} in a second pass.</p>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => onReviewReferralPass?.(lastDiscovery, passCue)}>
                Review {cueName}’s first pass <CaretRight size={14} aria-hidden="true" />
              </Button>
            </div>
          )}
        </section>
      )}

      {rows.length === 0 ? (
        <div className="investigation-empty leads-empty" role="status">
          <FolderOpen size={22} weight="light" aria-hidden="true" />
          <div>
            <h2>{notebook ? 'No open leads' : 'Preparing search records'}</h2>
            <p>{notebook ? 'Review your interviews or report findings.' : 'The case records are being prepared.'}</p>
          </div>
        </div>
      ) : (
        <div className="lead-groups" aria-label="Open leads">
          {firstSearch ? (
            <p className="lead-progress-explainer" id="first-search-hint">
              Start with <strong>Side door</strong>. Select <strong>Search</strong> to collect the records for Arthur’s shift.
            </p>
          ) : (
            <p className="lead-progress-explainer">{rows.length} open {rows.length === 1 ? 'lead' : 'leads'}. Completed searches are filed in Evidence.</p>
          )}
          {preparing && <p className="lead-preparation-note" role="status">Witness answering. Review collected records now; searches resume after the reply.</p>}
          {grouped.map((group) => (
            <section key={group.key} className="lead-register-group" aria-label={group.label}>
              <div className="ledger-heading lead-folder-heading">
                <h2><FolderSimple size={16} weight="regular" aria-hidden="true" /><span>{group.label}</span></h2>
                {group.items.length > 1 && <span>{group.items.length} open</span>}
              </div>
              <ul className="lead-register-list">
                {group.items.map((lead) => {
                  const status = notebook
                    ? resolveLeadStatus(lead.id, notebook)
                    : { gate: null, bypassLabel: null };
                  const displayTitle = getLeadDisplayTitle(lead);
                  const isOpen = openGateId === lead.id && Boolean(status.gate);
                  const err = isOpen && wrongOption !== null;
                  const isSearching = busy && searchingLead === lead.id;
                  const isFirstSearch = firstSearch && lead.id === FIRST_LEAD_ID;
                  const gateId = `verify-${lead.id}`;

                  return (
                    <li key={lead.id} id={`lead-${lead.id}`} tabIndex={-1} className="lead-register-item" data-expanded={isOpen || undefined} data-verify={Boolean(status.gate) || undefined}>
                      <div className="lead-register-row">
                        <div className="lead-row-main">
                          <span className="lead-register-title">{displayTitle}</span>
                          {status.bypassLabel && <span className="lead-register-status tip">{status.bypassLabel}</span>}
                          {status.gate && <span className="lead-register-status"><Lock size={13} aria-hidden="true" /> Check the record</span>}
                        </div>
                        {status.gate ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="lead-register-action"
                            data-action="verify"
                            aria-label={`${isOpen ? 'Close' : 'Verify'}: ${displayTitle}`}
                            disabled={busy && !preparing}
                            aria-expanded={isOpen}
                            aria-controls={isOpen ? gateId : undefined}
                            onClick={() => {
                              setOpenGateId(isOpen ? null : lead.id);
                              setTentativeOption(null);
                              setWrongOption(null);
                              setReviewSources(false);
                            }}
                          >
                            {isOpen ? 'Close' : 'Verify'}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant={isFirstSearch ? 'default' : 'secondary'}
                            size="sm"
                            className="lead-register-action"
                            id={isFirstSearch ? FIRST_LEAD_SEARCH_ID : undefined}
                            data-action="search"
                            data-first-search={isFirstSearch || undefined}
                            aria-describedby={isFirstSearch ? 'first-search-hint' : undefined}
                            aria-label={`${isSearching ? 'Searching…' : 'Search'}: ${displayTitle}`}
                            disabled={busy}
                            onClick={() => searchLead(lead.id)}
                          >
                            <MagnifyingGlass size={16} aria-hidden="true" />
                            {isSearching ? 'Searching…' : 'Search'}
                          </Button>
                        )}
                      </div>

                      {isOpen && status.gate && notebook && (
                        <div id={gateId} className="lead-verification">
                          <p id={`${gateId}-prompt`} className="lead-verification-prompt">{status.gate.prompt}</p>
                          <div className="lead-verification-sources">
                            <Button
                              type="button"
                              variant="ghost"
                              className="lead-source-toggle"
                              aria-label={`Review collected records: ${displayTitle}`}
                              aria-expanded={reviewSources}
                              aria-controls={gateId + '-sources'}
                              onClick={() => setReviewSources(open => !open)}
                            >
                              <span><FileText size={16} aria-hidden="true" /> Review collected records</span>
                              <CaretRight size={15} aria-hidden="true" />
                            </Button>
                            <div id={gateId + '-sources'} hidden={!reviewSources}>
                              {collectedGateSources(status.gate, notebook).map((source) => (
                                <article key={source.id} className="lead-source-record">
                                  <h3>{source.title}</h3>
                                  <p>{source.text}</p>
                                </article>
                              ))}
                              {collectedGateSources(status.gate, notebook).length === 0 && (
                                <p className="lead-source-missing">No supporting record in the notebook. Check the available leads first.</p>
                              )}
                            </div>
                          </div>
                          <div className="lead-verification-options" role="group" aria-labelledby={`${gateId}-prompt`}>
                            {status.gate.options.map((opt) => (
                              <Button
                                key={opt.id}
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="lead-verification-option"
                                data-incorrect={wrongOption === opt.id || undefined}
                                aria-describedby={wrongOption === opt.id ? gateId + '-error' : undefined}
                                disabled={busy && !preparing}
                                aria-pressed={preparing || tentativeOption !== null ? tentativeOption === opt.id : undefined}
                                onClick={() => {
                                  if (preparing || tentativeOption !== null) {
                                    setTentativeOption(opt.id);
                                    setWrongOption(null);
                                    return;
                                  }
                                  submitGate(lead.id, opt.id, status.gate!);
                                }}
                              >
                                {opt.label}
                              </Button>
                            ))}
                          </div>
                          {tentativeOption !== null && <div className="lead-tentative-choice">
                            <p>Tentative choice — not checked. {busy ? 'Verify and search once the reply arrives.' : 'Review your choice, then verify and search.'}</p>
                            <Button type="button" disabled={busy} onClick={() => submitGate(lead.id, tentativeOption, status.gate!)}>Verify and search</Button>
                          </div>}
                          {err && <p className="lead-verification-error" id={gateId + '-error'} role="alert">{status.gate.reviewHint}</p>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
