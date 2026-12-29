import { Fragment, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Notebook, WitnessId } from '@/types/game';
import { STARTER_QUESTIONS, WITNESS_NAME } from '@/lib/constants';
import { DitherAvatar } from '@/components/DitherAvatar';
import { ArrowClockwise, CaretRight, Lock } from '@/components/Icons';
import { Paperclip } from '@phosphor-icons/react';

export interface InterviewViewProps {
  notebook: Notebook | null;
  witness: WitnessId;
  busy: boolean;
  interviewBusy: boolean;
  canRetry: boolean;
  onSelectWitness: (id: WitnessId) => void;
  onAskStarter: (question: string) => void;
  onRequestAccept: () => void;
  onRequestDecline: () => void;
  onRetry: () => void;
}

export function InterviewView({
  notebook,
  witness,
  busy,
  interviewBusy,
  canRetry,
  onSelectWitness,
  onAskStarter,
  onRequestAccept,
  onRequestDecline,
  onRetry,
}: InterviewViewProps) {
  const witnesses = notebook?.witnesses ?? [];
  const turns = notebook?.transcript[witness] ?? [];
  const starters = STARTER_QUESTIONS[witness] ?? [];
  const cardTitles = new Map((notebook?.cards ?? []).map((card) => [card.id, card.title]));
  const activeWitness = WITNESS_NAME[witness];
  const offerVisible = Boolean(notebook?.offered && witness === 'june');
  const previousRecord = useRef({ witness, count: turns.length, offered: Boolean(notebook?.offered) });
  const arrivingIndex = previousRecord.current.witness === witness && turns.length > previousRecord.current.count
    ? turns.length - 1
    : -1;
  const arrivingOffer = offerVisible && previousRecord.current.witness === witness && !previousRecord.current.offered;

  useEffect(() => {
    previousRecord.current = { witness, count: turns.length, offered: Boolean(notebook?.offered) };
  }, [witness, turns.length, notebook?.offered]);

  return (
    <section className="interview-folio" aria-label="Witness interview notebook">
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
                    {!w.available ? 'Locked' : isSelected ? 'Current' : 'Available'}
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
                  <span className="witness-pill-wrap">{item}</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  {w.id === 'june'
                    ? 'Inspect the locker key register or ask Arthur first'
                    : 'Collect the records needed to unlock this witness'}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </ToggleGroup>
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
          {turns.length === 0 ? 'No testimony yet' : turns.length === 1 ? '1 entry' : `${turns.length} entries`}
        </span>
      </div>
      <p className="interview-record-disclaimer">
        Testimony is not verified evidence.
      </p>

      {turns.length > 0 || interviewBusy ? (
        <div className="thread interview-record" role="log" aria-label={`${activeWitness} interview record`} aria-live="polite" aria-relevant="additions text">
          {turns.map((turn, idx) => (
            <Fragment key={`${turn.pass}-${idx}`}>
              {(idx === 0 || turns[idx - 1].pass !== turn.pass) && (
                <div className="interview-pass-rule"><span>Pass {turn.pass}</span></div>
              )}
              <article className="thread-turn interview-record-entry" data-arriving={idx === arrivingIndex || undefined} aria-label={`Record entry ${idx + 1}, pass ${turn.pass}`}>
                <span className="interview-entry-number" aria-hidden="true">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="interview-entry-content">
                  {turn.question && (
                    <div className="turn-q">
                      <span className="interview-speaker">Investigator · Question</span>
                      <p>{turn.question}</p>
                    </div>
                  )}
                  <div className="turn-a">
                    <div className="turn-a-body">
                      {turn.answer && (
                        <>
                          <div className="interview-speaker-row">
                            <DitherAvatar id={witness} size={18} />
                            <span className="interview-speaker">{activeWitness} · Dialogue</span>
                          </div>
                          <p className="turn-a-text">{turn.answer}</p>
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
                    </div>
                  </div>
                  {turn.shown.length > 0 && (
                    <div className="interview-exhibit-line">
                      <Paperclip size={12} weight="regular" aria-hidden="true" />
                      <span>Exhibits shown: {turn.shown.map((id) => cardTitles.get(id) ?? id).join(' · ')}</span>
                    </div>
                  )}
                </div>
              </article>
            </Fragment>
          ))}
          {interviewBusy && (
            <div className="interview-pending" role="status">
              <span className="interview-pending-mark" aria-hidden="true"><i /><i /><i /></span>
              <span>Interview action in progress…</span>
            </div>
          )}
        </div>
      ) : (
        <div className="interview-empty-record">
          {!notebook && <div className="interview-empty-line">Preparing the case notebook…</div>}
          <h3 className="interview-starter-title">Suggested questions</h3>
          <div className="starter-list">
            {starters.map((q) => (
              <Button
                key={q}
                type="button"
                variant="ghost"
                className="starter-q h-auto justify-between whitespace-normal"
                disabled={busy || !notebook}
                onClick={() => onAskStarter(q)}
              >
                <span>{q}</span>
                <CaretRight size={14} weight="regular" aria-hidden="true" />
              </Button>
            ))}
          </div>
        </div>
      )}

      {canRetry && (
        <div className="interview-retry">
          <p>Retry the previous interview action once.</p>
          <Button type="button" variant="secondary" size="sm" disabled={interviewBusy} onClick={onRetry}>
            <ArrowClockwise size={14} weight="regular" aria-hidden="true" />
            <span>Retry once</span>
          </Button>
        </div>
      )}
    </section>
  );
}
