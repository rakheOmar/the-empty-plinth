import { Message, MessageContent } from '@/components/ui/message';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import {
  MessageScroller, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider,
  MessageScrollerViewport, MessageScrollerButton,
} from '@/components/ui/message-scroller';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ModelHealthState, Notebook, WitnessId } from '@/types/game';
import { WITNESS_NAME } from '@/lib/constants';
import { getInterviewSuggestions } from '@/lib/investigation-guidance';
import { getWitnessReferrals } from '@/lib/witness-referrals';
import { arrivingRecordIndex, followsRecord, fullyVisibleRecord, responseArrivalAction, scrollForRecord } from '@/lib/interview-follow';
import { DitherAvatar } from '@/components/DitherAvatar';
import { ArrowClockwise, CaretRight, Lock } from '@/components/Icons';
import { Paperclip } from '@phosphor-icons/react';

function InvestigatorMessage({ question }: { question: string }) {
  return (
    <Message align="end" className="turn-q">
      <MessageContent>
        <Bubble align="end" variant="muted">
          <BubbleContent><span className="sr-only">Investigator · Question </span>{question}</BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

export interface InterviewViewProps {
  pendingQuestion?: string;
  notebook: Notebook | null;
  closed?: boolean;
  witness: WitnessId;
  busy: boolean;
  interviewBusy: boolean;
  canRetry: boolean;
  modelHealth?: ModelHealthState;
  modelAction?: () => void;
  modelLabel?: string;
  onOpenLeads?: () => void;
  onFollowReferral?: (leadId: string) => void;
  onSelectWitness: (id: WitnessId) => void;
  onPrepareQuestion: (question: string, cardIds: readonly string[]) => void;
  onRequestAccept: () => void;
  onRequestDecline: () => void;
  onRetry: () => void;
}

export function InterviewView({
  notebook,
  closed = Boolean(notebook?.filed),
  witness,
  busy,
  interviewBusy,
  pendingQuestion,
  canRetry,
  modelHealth,
  modelAction,
  modelLabel,
  onOpenLeads,
  onFollowReferral,
  onSelectWitness,
  onPrepareQuestion,
  onRequestAccept,
  onRequestDecline,
  onRetry,
}: InterviewViewProps) {
  const witnesses = notebook?.witnesses ?? [];
  const turns = notebook?.transcript[witness] ?? [];
  const starters = closed ? [] : getInterviewSuggestions(notebook, witness);
  const referrals = closed || !onFollowReferral ? [] : getWitnessReferrals(notebook, witness);
  const signedSato = witness === 'sato' && Boolean(witnesses.find(entry => entry.id === 'sato')?.signed);
  const cardTitles = new Map((notebook?.cards ?? []).map((card) => [card.id, card.title]));
  const activeWitness = WITNESS_NAME[witness];
  const offerVisible = !closed && Boolean(notebook?.offered && witness === 'june');
  const viewportRef = useRef<HTMLDivElement>(null);
  const latestRef = useRef<HTMLElement>(null);
  const pendingRef = useRef<HTMLDivElement>(null);
  const responseViewRef = useRef<HTMLButtonElement>(null);
  const following = useRef(true);
  const mounted = useRef(false);
  const [unread, setUnread] = useState<string | null>(null);
  const previousRecord = useRef({ witness, count: turns.length, offered: Boolean(notebook?.offered), busy: interviewBusy });
  const arrivingIndex = arrivingRecordIndex(previousRecord.current, { witness, count: turns.length });
  const arrivingOffer = offerVisible && previousRecord.current.witness === witness && !previousRecord.current.offered;
  const recordKey = `${witness}:${turns.length}`;
  const unreadResponse = !closed && unread === recordKey;

  const getPanel = () => viewportRef.current;
  const isVisible = (panel: HTMLElement) => panel.clientHeight > 0 && !panel.closest('[inert]');
  const scrollRecord = (panel: HTMLElement, record: HTMLElement) => {
    const viewport = panel.getBoundingClientRect();
    const bounds = record.getBoundingClientRect();
    const answer = record.querySelector<HTMLElement>('.turn-a');
    const target = answer && bounds.bottom - bounds.top > viewport.bottom - viewport.top
      ? answer.getBoundingClientRect() : bounds;
    panel.scrollTop = scrollForRecord(panel.scrollTop, panel.scrollHeight - panel.clientHeight, viewport, target);
  };

  useEffect(() => {
    const panel = getPanel();
    if (!panel) return;
    const before = previousRecord.current;
    previousRecord.current = { witness, count: turns.length, offered: Boolean(notebook?.offered), busy: interviewBusy };
    if (!mounted.current || before.witness !== witness) {
      mounted.current = true;
      setUnread(null);
      following.current = isVisible(panel) && followsRecord(panel.getBoundingClientRect(), latestRef.current?.getBoundingClientRect() ?? null);
      return;
    }
    if (closed) {
      setUnread(null);
      return;
    }
    if (arrivingIndex >= 0 && latestRef.current) {
      const action = responseArrivalAction(true, isVisible(panel), following.current,
        fullyVisibleRecord(panel.getBoundingClientRect(), latestRef.current.getBoundingClientRect()),
        document.activeElement === responseViewRef.current);
      if (action === 'follow') {
        scrollRecord(panel, latestRef.current);
        setUnread(null);
        following.current = true;
      } else {
        setUnread(recordKey);
      }
    } else if (!before.busy && interviewBusy && following.current && pendingRef.current && isVisible(panel)) {
      scrollRecord(panel, pendingRef.current);
    }
  }, [witness, turns.length, notebook?.offered, interviewBusy, closed, arrivingIndex, recordKey]);

  useEffect(() => {
    const panel = getPanel();
    if (!panel) return;
    const track = () => {
      const target = pendingRef.current ?? latestRef.current;
      following.current = isVisible(panel) && followsRecord(panel.getBoundingClientRect(), target?.getBoundingClientRect() ?? null);
      if (!isVisible(panel) || !latestRef.current || document.activeElement === responseViewRef.current) return;
      if (fullyVisibleRecord(panel.getBoundingClientRect(), latestRef.current.getBoundingClientRect())) setUnread(null);
    };
    panel.addEventListener('scroll', track, { passive: true });
    return () => panel.removeEventListener('scroll', track);
  }, [witness]);

  function viewResponse() {
    const panel = getPanel();
    const record = latestRef.current;
    if (!panel || !record || !isVisible(panel)) return;
    const wasFocused = document.activeElement === responseViewRef.current;
    scrollRecord(panel, record);
    following.current = true;
    if (wasFocused) record.focus({ preventScroll: true });
    setUnread(null);
  }

  return (
    <MessageScrollerProvider key={witness} autoScroll defaultScrollPosition="start">
      <MessageScroller className="interview-chat">
        <MessageScrollerViewport ref={viewportRef} aria-label="Witness interview notebook">
          <MessageScrollerContent className="interview-folio" role="presentation">
            {witnesses.length > 0 && (
              <ToggleGroup
                type="single"
                value={witness}
                onValueChange={(next) => {
                  if (next) onSelectWitness(next as WitnessId);
                }}
                className="witness-strip w-full"
                aria-label="Select a witness"
              >
                {witnesses.map((w) => {
                  const isSelected = w.id === witness;
                  const item = (
                    <ToggleGroupItem
                      key={w.id}
                      value={w.id}
                      className="witness-pill h-auto w-full justify-start"
                      disabled={!w.available}
                      aria-label={w.available ? w.title : `${w.title} (locked)`}
                    >
                      <DitherAvatar id={w.id} size={24} />
                      <span className="witness-pill-info">
                        <span className="witness-pill-name">{w.title.split(' ')[0]}</span>
                        <span className="witness-pill-status">
                          {!w.available ? 'Locked' : isSelected ? 'Current' : closed ? 'On record' : 'Available'}
                        </span>
                      </span>
                      {!w.available ? (
                        <span className="lock-ic" aria-hidden="true">
                          <Lock size={12} weight="regular" aria-hidden="true" />
                        </span>
                      ) : isSelected ? (
                        <span className="seated-dot" aria-hidden="true" />
                      ) : null}
                    </ToggleGroupItem>
                  );

                  return w.available ? item : (
                    <Tooltip key={w.id}>
                      <TooltipTrigger asChild>
                        <span className="witness-pill-wrap" tabIndex={0} role="group" aria-label={w.title + ' (locked)'}>{item}</span>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={6}>
                        {closed ? 'This witness was not unlocked before the case closed' : w.id === 'june'
                          ? 'Follow a lead that connects this witness to the investigation, or ask Arthur first'
                          : 'Collect the records needed to unlock this witness'}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </ToggleGroup>
            )}

            {unreadResponse && (
              <div className="new-response-notice" role="status">
                <Button ref={responseViewRef} type="button" variant="secondary" size="sm" onClick={viewResponse}>
                  New response · View <CaretRight size={14} weight="regular" aria-hidden="true" />
                </Button>
              </div>
            )}

            {offerVisible && (
              <section className="interview-offer" data-arriving={arrivingOffer || undefined} aria-label="Confidentiality offer">
                <header className="interview-offer-heading">
                  <Lock size={15} weight="regular" aria-hidden="true" />
                  <h2>Confidentiality offer</h2>
                </header>
                <p>
                  June offers a signed correction in exchange for keeping her name out of the public report.
                </p>
                <div className="interview-offer-actions">
                  <Button type="button" size="sm" disabled={busy} onClick={onRequestAccept}>
                    Accept offer
                  </Button>
                  <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onRequestDecline}>
                    Decline
                  </Button>
                </div>
              </section>
            )}

            <div className="interview-record-heading">
              <h2>{activeWitness}</h2>
              <span className="interview-record-count">
                {turns.length === 0 ? closed ? 'No testimony recorded' : 'No testimony yet' : turns.length === 1 ? '1 entry' : `${turns.length} entries`}
              </span>
            </div>
            <p className="interview-record-disclaimer">
              {closed ? 'Case closed. Testimony is available for review only.' : 'Testimony is not verified evidence.'}
            </p>
            {!closed && modelHealth === 'offline' && !interviewBusy && (
              <div className="interview-unavailable-note" role="note">
                {modelAction ? (
                  <Button variant="secondary" onClick={modelAction}>{modelLabel === 'Enable AI' ? 'Enable AI witnesses' : modelLabel}</Button>
                ) : <p>The witness model is offline. You can keep investigating through the documents.</p>}
                {onOpenLeads && <Button type="button" size="sm" variant="secondary" onClick={onOpenLeads}>Search records <CaretRight size={13} aria-hidden="true" /></Button>}
              </div>
            )}

            {turns.length > 0 || (!closed && interviewBusy) ? (
              <div className="thread interview-record" role="log" aria-label={`${activeWitness} interview record`} aria-live="polite" aria-relevant="additions text">
                {turns.map((turn, idx) => (
                  <MessageScrollerItem key={`${turn.pass}-${idx}`} messageId={`${witness}-${idx}`} scrollAnchor={Boolean(turn.question)}>
                    {(idx === 0 || turns[idx - 1].pass !== turn.pass) && (
                      <div className="interview-pass-rule"><span>Pass {turn.pass}</span></div>
                    )}
                    <article ref={idx === turns.length - 1 ? latestRef : undefined} tabIndex={-1} className="thread-turn interview-record-entry" data-arriving={idx === arrivingIndex || undefined} aria-label={`Record entry ${idx + 1}, pass ${turn.pass}`}>
                      <span className="interview-entry-number" aria-hidden="true">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="interview-entry-content">
                        {turn.question && <InvestigatorMessage question={turn.question} />}
                        <Message className="turn-a">
                          <MessageContent className="turn-a-body">
                            {turn.answer && turn.answer !== turn.line && (
                              <>
                                <div className="interview-speaker-row">
                                  <DitherAvatar id={witness} size={18} />
                                  <span className="interview-speaker">{activeWitness} · Dialogue</span>
                                </div>
                                <Bubble variant="ghost">
                                  <BubbleContent><p className="turn-a-text">{turn.answer}</p></BubbleContent>
                                </Bubble>
                              </>
                            )}
                            {turn.line && (
                              <div className="interview-statement">
                                <span className="interview-speaker">Recorded statement</span>
                                <p className="turn-a-note">{turn.line}</p>
                              </div>
                            )}
                            {!turn.answer && !turn.line && (
                              <div className="interview-record-note">
                                <span className="interview-speaker">Record note</span>
                                <p className="turn-a-note">
                                  {turn.question
                                    ? 'No usable spoken answer was recorded.'
                                    : (() => {
                                        const entries = Object.values(turn.board ?? {});
                                        const placed = entries.filter((v) => v !== 'unknown').length;
                                        return entries.length > 0
                                          ? `Reconstruction recorded (${placed}/${entries.length} placed).`
                                          : 'Reconstruction updated.';
                                      })()}
                                </p>
                              </div>
                            )}
                          </MessageContent>
                        </Message>
                        {turn.shown.length > 0 && (
                          <div className="interview-exhibit-line">
                            <Paperclip size={12} weight="regular" aria-hidden="true" />
                            <span>Exhibits shown: {turn.shown.map((id) => cardTitles.get(id) ?? id).join(' · ')}</span>
                          </div>
                        )}
                        {referrals.filter(referral => referral.turnIndex === idx).map(referral => (
                          <Button key={referral.leadId} type="button" variant="secondary" className="interview-referral"
                            disabled={busy} onClick={() => onFollowReferral?.(referral.leadId)}>
                            <span>
                              <span className="interview-referral-label">Follow referral</span>
                              <span>{referral.title}</span>
                            </span>
                            <CaretRight size={15} weight="regular" aria-hidden="true" />
                          </Button>
                        ))}
                      </div>
                    </article>
                  </MessageScrollerItem>
                ))}
                {!closed && interviewBusy && (
                  <MessageScrollerItem messageId={`${witness}-${turns.length}`} scrollAnchor={Boolean(pendingQuestion)}>
                    {pendingQuestion && <InvestigatorMessage question={pendingQuestion} />}
                    <div ref={pendingRef} className="interview-pending" role="status">
                      <span>Interview action in progress…</span>
                    </div>
                  </MessageScrollerItem>
                )}
              </div>
            ) : !notebook ? (
              <div className="interview-empty-record">
                <div className="interview-empty-line">Preparing the case notebook…</div>
              </div>
            ) : null}

            {starters.length > 0 && !interviewBusy && (
              <section className="interview-empty-record" aria-label={turns.length > 0 ? 'Questions from collected records' : 'Suggested questions'}>
                <h3 className="interview-starter-title">{signedSato ? 'Separate motive questions' : turns.length > 0 ? 'Follow up on the record' : 'Suggested questions'}</h3>
                {signedSato && <p className="interview-signed-scope">Custody is signed. These collected records concern the separate question of motive.</p>}
                <p className="interview-draft-instruction">Choose a draft to replace your current question and attachments. Review or edit it, then Send.</p>
                <div className="starter-list">
                  {starters.map(({ question, cards }) => {
                    const attachments = cards.length > 0 ? 'Attach: ' + cards.map((id) => cardTitles.get(id) ?? id).join(' · ') : 'No exhibits';
                    return (
                      <Button
                        key={question}
                        type="button"
                        variant="ghost"
                        className="starter-q h-auto justify-between whitespace-normal"
                        disabled={busy || !notebook}
                        aria-label={`Draft this question: ${question} ${attachments}`}
                        onClick={() => onPrepareQuestion(question, cards)}
                      >
                        <span className="flex min-w-0 flex-col gap-1">
                          <span>{question}</span>
                          <span className={cards.length ? 'starter-exhibits' : 'sr-only'}>
                            {attachments}
                          </span>
                        </span>
                        <span className="starter-draft-cta" aria-hidden="true"><CaretRight size={14} weight="regular" /></span>
                      </Button>
                    );
                  })}
                </div>
              </section>
            )}

            {!closed && !offerVisible && !interviewBusy && modelHealth !== 'offline' && turns.length > 0 && starters.length === 0 && referrals.length === 0 && Boolean(notebook?.leads.length) && onOpenLeads && (
              <section className="interview-unavailable-note" aria-label="Next investigative step">
                <p>Check the witness’s account against the records. Follow an open lead to collect more evidence.</p>
                <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={onOpenLeads}>Check open leads <CaretRight size={13} aria-hidden="true" /></Button>
              </section>
            )}

            {!closed && canRetry && (
              <div className="interview-retry">
                <p>Retry the previous interview action once.</p>
                <Button type="button" variant="secondary" size="sm" disabled={interviewBusy} onClick={onRetry}>
                  <ArrowClockwise size={14} weight="regular" aria-hidden="true" />
                  <span>Retry once</span>
                </Button>
              </div>
            )}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton className="chat-latest" />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
