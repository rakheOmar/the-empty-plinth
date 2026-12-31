import { InputGroup, InputGroupTextarea, InputGroupButton } from '@/components/ui/input-group';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { InterviewMode, Notebook, SlotId, Stance, WitnessId } from '@/types/game';
import { getCustodyReplyGuidance } from '@/lib/investigation-guidance';
import { isShareableExhibit } from '@/lib/evidence-access';
import { MAX_QUESTION_BYTES, questionByteLength, formatSlotLabel, WITNESS_NAME } from '@/lib/constants';
import { ArrowUp, Plus, X } from '@/components/Icons';
import { CaretDown, Check, Clock, Paperclip } from '@phosphor-icons/react';

export interface InterviewComposerProps {
  notebook: Notebook | null;
  witness: WitnessId;
  mode: InterviewMode;
  stance: Stance;
  question: string;
  confrontSlot: SlotId;
  pinned: string[];
  pinOpen: boolean;
  canSend: boolean;
  interviewBusy: boolean;
  onChangeQuestion: (value: string) => void;
  onChangeMode: (mode: InterviewMode) => void;
  onChangeStance: (stance: Stance) => void;
  onSetPinOpen: (open: boolean) => void;
  onTogglePin: (cardId: string) => void;
  onUnpin: (cardId: string) => void;
  canClearPins: boolean;
  onClearPins: () => boolean;
  onSend: () => void;
}

const MODE_LABELS: Record<InterviewMode, string> = {
  ask: 'Ask',
  reconstruct: 'Reconstruct',
  confront: 'Confront',
  question: 'Question',
  reply: 'Reply',
};

const STANCE_LABELS: Record<Stance, string> = {
  press: 'Press',
  reassure: 'Reassure',
  'cite-policy': 'Cite policy',
};

function describeAction(mode: InterviewMode, slot: SlotId): string {
  if (mode === 'reply') return 'Put the custody draft to Sato';
  if (mode !== 'confront') return `${MODE_LABELS[mode]} with attached exhibits`;
  return `Confront ${formatSlotLabel(slot, 'spoken')}`;
}

export function InterviewComposer({
  notebook,
  witness,
  mode,
  stance,
  question,
  confrontSlot,
  pinned,
  pinOpen,
  canSend,
  interviewBusy,
  onChangeQuestion,
  onChangeMode,
  onChangeStance,
  onSetPinOpen,
  onTogglePin,
  onUnpin,
  canClearPins,
  onClearPins,
  onSend,
}: InterviewComposerProps) {
  const currentW = notebook?.witnesses.find((w) => w.id === witness);
  const modes: InterviewMode[] = currentW?.modes.length ? currentW.modes : ['ask', 'question'];
  const cards = (notebook?.cards ?? []).filter(card => isShareableExhibit(notebook, card.id));
  const hasPrivateCorrection = Boolean(notebook?.protected && notebook.cards.some(card => card.id === 'correction'));
  const pinChips = pinned
    .map((id) => cards.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const reply = mode === 'reply' ? getCustodyReplyGuidance(notebook, witness, pinned) : null;
  const sendReady = canSend && !interviewBusy && (mode !== 'reply' || reply?.ready === true);
  const actionLabel = mode === 'reply' && !reply ? 'Reply unavailable' : describeAction(mode, confrontSlot);
  const displayedChips = reply ? pinChips.filter(chip => !reply.records.some(card => card.id === chip.id)) : pinChips;
  const availableAttachments = reply ? reply.records : cards;
  const firstName = WITNESS_NAME[witness].split(' ')[0];
  const attachRef = useRef<HTMLButtonElement>(null);
  const previous = useRef({ witness, mode, stance, pinned });
  const sameWitness = previous.current.witness === witness;
  const modeChanged = sameWitness && previous.current.mode !== mode;
  const stanceChanged = sameWitness && previous.current.stance !== stance;
  const questionBytes = mode === 'ask' ? questionByteLength(question) : 0;
  const showBudget = mode === 'ask' && questionBytes >= MAX_QUESTION_BYTES - 80;
  const overBudget = questionBytes > MAX_QUESTION_BYTES;

  useEffect(() => {
    previous.current = { witness, mode, stance, pinned };
  }, [witness, mode, stance, pinned]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (sendReady) onSend();
    }
  };

  return (
    <div className="interview-composer" role="region" aria-label={`Interview actions for ${firstName}`} aria-busy={interviewBusy}>
      {pinChips.length > 0 && (
        <details className="interview-attachments">
          <summary>
            <Paperclip size={15} aria-hidden="true" />
            {pinChips.length} {pinChips.length === 1 ? 'exhibit' : 'exhibits'} attached
            <CaretDown size={14} aria-hidden="true" />
          </summary>
          {displayedChips.length > 0 && <div className="floating-pin-chips" aria-label="Attached exhibits">
            {displayedChips.map((chip) => (
              <Badge
                key={chip.id}
                variant="secondary"
                asChild
                className="floating-chip"
                data-added={(sameWitness && !previous.current.pinned.includes(chip.id)) || undefined}
              >
                <button
                  type="button"
                  aria-label={`Detach ${chip.title}`}
                  title={chip.title}
                  onClick={(e) => {
                    const focused = document.activeElement === e.currentTarget;
                    onUnpin(chip.id);
                    if (focused) attachRef.current?.focus();
                  }}
                >
                  <span>{chip.title}</span>
                  <X size={11} weight="bold" aria-hidden="true" />
                </button>
              </Badge>
            ))}
          </div>}
          <Button
            type="button"
            variant="ghost"
            className="interview-clear-attachments"
            disabled={!canClearPins}
            title="Clear shared attachments. Your question and evidence collection stay unchanged."
            onClick={(event) => {
              const focused = document.activeElement === event.currentTarget;
              if (onClearPins() && focused) attachRef.current?.focus();
            }}
          >
            Clear attachments ({pinChips.length})
          </Button>
        </details>
      )}

      <div className="interview-composer-tools">
        <Select<InterviewMode> value={mode} onValueChange={(next) => { if (next) onChangeMode(next); }}>
          <SelectTrigger className="interview-tool-select tool-select" aria-label="Interview mode" title={MODE_LABELS[mode]}>
            <span className="interview-control-stack">
              <span className="interview-control-label">Mode</span>
              <SelectValue data-changing={modeChanged || undefined}>{MODE_LABELS[mode]}</SelectValue>
            </span>
          </SelectTrigger>
          <SelectContent side="top" align="start" alignItemWithTrigger={false} className="archival-popover interview-select-popover">
            {modes.map((m) => (
              <SelectItem key={m} value={m} className="interview-select-item">
                {MODE_LABELS[m]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select<Stance> value={stance} onValueChange={(next) => { if (next) onChangeStance(next); }}>
          <SelectTrigger className="interview-tool-select tool-select" aria-label="Interview stance" title={STANCE_LABELS[stance]}>
            <span className="interview-control-stack">
              <span className="interview-control-label">Stance</span>
              <SelectValue data-changing={stanceChanged || undefined}>{STANCE_LABELS[stance]}</SelectValue>
            </span>
          </SelectTrigger>
          <SelectContent side="top" align="start" alignItemWithTrigger={false} className="archival-popover interview-select-popover">
            {(Object.keys(STANCE_LABELS) as Stance[]).map((s) => (
              <SelectItem key={s} value={s} className="interview-select-item">
                {STANCE_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Popover open={pinOpen} onOpenChange={onSetPinOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              ref={attachRef}
              className="interview-attach-button"
              data-active={pinOpen || pinChips.length > 0}
              aria-label={`Attach exhibits (${pinChips.length} attached)`}
              aria-expanded={pinOpen}
            >
              <Plus size={15} weight="regular" aria-hidden="true" />
              <span className="interview-attach-label" aria-hidden="true">
                <span>Exhibits</span>
                {pinChips.length > 0 && <span className="interview-attach-count">{pinChips.length}</span>}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="end"
            sideOffset={8}
            collisionPadding={12}
            className="archival-popover pill-popover-content interview-exhibit-popover"
            aria-label="Attach collected exhibits"
          >
            <div className="interview-exhibit-header">
              <h2>{reply ? 'Custody reply exhibits' : 'Collected exhibits'}</h2>
              <span>{reply ? reply.attached.length : pinChips.length} attached</span>
            </div>
            {availableAttachments.length > 0 ? (
              <ScrollArea className="interview-exhibit-scroll">
                <div className="pin-popover-list">
                  {availableAttachments.map((card) => {
                    const id = `pin-${card.id}`;
                    return (
                      <label key={card.id} htmlFor={id} className="check-row" data-checked={pinned.includes(card.id)}>
                        <Checkbox
                          id={id}
                          checked={pinned.includes(card.id)}
                          onCheckedChange={() => onTogglePin(card.id)}
                        />
                        <span>{card.title}</span>
                      </label>
                    );
                  })}
                </div>
              </ScrollArea>
            ) : (
              <p className="interview-no-exhibits">{hasPrivateCorrection ? 'No shareable exhibits yet.' : 'No exhibits collected yet.'}</p>
            )}
            {hasPrivateCorrection && <p className="interview-no-exhibits">The signed correction stays in the private addendum.</p>}
            <Button type="button" variant="secondary" size="sm" className="interview-exhibit-done" onClick={() => onSetPinOpen(false)}>
              Done
            </Button>
          </PopoverContent>
        </Popover>
      </div>

      {mode === 'reply' && (
        <section className="interview-reply-brief" aria-label="Custody right of reply">
          {reply ? (
            <>
              <p className="reply-proposition"><strong>Public custody draft</strong> {reply.proposition}</p>
              <div className="reply-source-pair" role="group" aria-label="Required custody exhibits">
                {reply.records.map(card => (
                  <Button
                    key={card.id}
                    type="button"
                    variant="ghost"
                    className="reply-source-button"
                    aria-pressed={reply.attached.includes(card.id)}
                    aria-label={`${reply.attached.includes(card.id) ? 'Detach' : 'Attach'} ${card.title} for custody reply`}
                    disabled={interviewBusy}
                    onClick={() => onTogglePin(card.id)}
                  >
                    {reply.attached.includes(card.id) ? <Check size={15} weight="bold" aria-hidden="true" /> : <Paperclip size={15} aria-hidden="true" />}
                    <span>{card.title}</span>
                  </Button>
                ))}
              </div>
              <p className="reply-scope" role="status">
                {reply.extras.length > 0 ? 'Remove unrelated attachments before sending.'
                  : reply.ready ? (reply.records.length === 2 ? 'Both public records attached. Reply concerns custody only.' : 'All required public records attached. Reply concerns custody only.')
                  : (reply.records.length === 2 ? 'Attach both records before sending. Reply concerns custody only.' : 'Attach all required records before sending. Reply concerns custody only.')}
              </p>
              {reply.extras.length > 0 && (
                <Button type="button" variant="ghost" className="reply-clear-extras" disabled={interviewBusy} onClick={() => reply.extras.forEach(onUnpin)}>
                  Remove other attachments ({reply.extras.length})
                </Button>
              )}
            </>
          ) : (
            <p className="reply-scope">This reply is not available. Choose Ask or Question.</p>
          )}
        </section>
      )}

      <InputGroup aria-label="Witness prompt" className="composer-pill" data-over-budget={overBudget || undefined}>
        {mode === 'ask' ? (
          <>
            <InputGroupTextarea
              id="question"
              rows={2}
              enterKeyHint="send"
              className="pill-input"
              aria-label={`Question for ${firstName}`}
              aria-describedby={showBudget ? 'question-keyboard-hint question-budget' : 'question-keyboard-hint'}
              aria-invalid={overBudget || undefined}
              placeholder={`Ask ${firstName}…`}
              value={question}
              onChange={(e) => onChangeQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <span className="sr-only" id="question-keyboard-hint">Enter sends the question. Shift+Enter adds a new line.</span>
          </>
        ) : (
          <div className="interview-composer-action" aria-label="Selected interview action" title={actionLabel}>
            {actionLabel}
          </div>
        )}
        {showBudget && (
          <span className="question-budget" id="question-budget">
            <span aria-hidden="true">{questionBytes}/{MAX_QUESTION_BYTES}</span>
            <span className="sr-only">
              {questionBytes} of {MAX_QUESTION_BYTES} bytes used.{overBudget ? ' Shorten the question.' : ''}
            </span>
          </span>
        )}
        <InputGroupButton
          type="button"
          size="sm"
          className={sendReady ? 'pill-send-btn ready' : 'pill-send-btn'}
          data-pending={interviewBusy || undefined}
          aria-label={interviewBusy ? 'Interview action in progress' : mode === 'ask' ? 'Send question' : `Send ${MODE_LABELS[mode].toLowerCase()} action`}
          disabled={!sendReady}
          onClick={() => { if (sendReady) onSend(); }}
        >
          <span className="composer-send-label" aria-hidden="true">
            Send <ArrowUp size={14} weight="bold" />
          </span>
          <span className="composer-send-label composer-working-label" aria-hidden="true">
            Working <Clock size={14} weight="regular" />
          </span>
        </InputGroupButton>
      </InputGroup>
    </div>
  );
}
