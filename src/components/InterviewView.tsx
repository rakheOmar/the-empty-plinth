import type { KeyboardEvent, RefObject } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type {
  InterviewMode,
  Notebook,
  SlotId,
  Stance,
  WitnessId,
} from '@/types/game';
import { STARTER_QUESTIONS, WITNESS_NAME } from '@/lib/constants';
import { DitherAvatar } from '@/components/DitherAvatar';
import {
  ArrowClockwise,
  ArrowUp,
  CaretRight,
  Lock,
  Plus,
  X,
} from '@/components/Icons';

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

  return (
    <>
      <div className="witness-strip" role="group" aria-label="Witnesses">
        {witnesses.map((w) => {
          const isSelected = w.id === witness;
          const button = (
            <button
              key={w.id}
              type="button"
              className="witness-pill"
              aria-pressed={isSelected}
              disabled={!w.available}
              onClick={() => onSelectWitness(w.id)}
            >
              <DitherAvatar id={w.id} size={24} />
              <span className="witness-pill-name">{w.title.split(' ')[0]}</span>
              {!w.available ? (
                <span className="lock-ic" aria-hidden="true">
                  <Lock size={12} weight="regular" aria-hidden="true" />
                </span>
              ) : isSelected ? (
                <span className="seated-dot" title="Seated" aria-hidden="true" />
              ) : null}
            </button>
          );

          if (!w.available) {
            return (
              <Tooltip key={w.id}>
                <TooltipTrigger asChild>
                  <span className="witness-pill-wrap">{button}</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Inspect the locker key register or ask Arthur first
                </TooltipContent>
              </Tooltip>
            );
          }

          return button;
        })}
      </div>

      {notebook?.offered && witness === 'june' && (
        <div className="offer-bar">
          <p>
            June offers a signed correction in exchange for keeping her name out of the public report.
          </p>
          <div className="btn-row">
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={busy}
              onClick={onRequestAccept}
            >
              Accept
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={busy}
              onClick={onRequestDecline}
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {turns.length > 0 || interviewBusy ? (
        <div className="thread" aria-live="polite">
          {turns.map((turn, idx) => (
            <div key={`${turn.pass}-${idx}`} className="thread-turn">
              {turn.question && <div className="turn-q">{turn.question}</div>}
              <div className="turn-a">
                <DitherAvatar id={witness} size={24} />
                <div className="turn-a-body">
                  {turn.answer && <p className="turn-a-text">{turn.answer}</p>}
                  {turn.line && <p className="turn-a-note">On record: {turn.line}</p>}
                  {!turn.answer && !turn.line && (
                    <p className="turn-a-note">Reconstruction updated.</p>
                  )}
                </div>
              </div>
            </div>
          ))}
          {interviewBusy && (
            <div className="turn-a">
              <DitherAvatar id={witness} size={24} />
              <div className="typing-dots" role="status" aria-label="Thinking">
                <i />
                <i />
                <i />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="starter-list">
          {starters.map((q) => (
            <button
              key={q}
              type="button"
              className="starter-q"
              disabled={interviewBusy || busy || !notebook}
              onClick={() => onAskStarter(q)}
            >
              <span>{q}</span>
              <CaretRight size={14} weight="regular" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {canRetry && (
        <div className="btn-row">
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={interviewBusy}
            onClick={onRetry}
          >
            <ArrowClockwise size={13} weight="regular" aria-hidden="true" />
            <span>Retry once</span>
          </button>
        </div>
      )}
    </>
  );
}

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
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onChangeQuestion: (value: string) => void;
  onChangeMode: (mode: InterviewMode) => void;
  onChangeStance: (stance: Stance) => void;
  onSetPinOpen: (open: boolean) => void;
  onTogglePin: (cardId: string) => void;
  onUnpin: (cardId: string) => void;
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
  textareaRef,
  onChangeQuestion,
  onChangeMode,
  onChangeStance,
  onSetPinOpen,
  onTogglePin,
  onUnpin,
  onSend,
}: InterviewComposerProps) {
  const currentW = notebook?.witnesses.find((w) => w.id === witness);
  const modes: InterviewMode[] = currentW?.modes.length
    ? currentW.modes
    : ['ask', 'question'];
  const cards = notebook?.cards ?? [];
  const pinChips = pinned
    .map((id) => cards.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const firstName = WITNESS_NAME[witness].split(' ')[0];

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  return (
    <Popover open={pinOpen} onOpenChange={onSetPinOpen}>
      <PopoverAnchor asChild>
        <div className="composer">
          {pinChips.length > 0 && (
            <div className="pin-chips" aria-label="Attached exhibits">
              {pinChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className="pin-chip"
                  aria-label={`Detach ${chip.title}`}
                  onClick={() => onUnpin(chip.id)}
                >
                  <span>{chip.title}</span>
                  <X size={11} weight="bold" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            id="question"
            rows={mode === 'ask' ? 2 : 1}
            aria-label={`Question for ${firstName}`}
            placeholder={
              mode === 'ask'
                ? `Ask ${firstName}…`
                : mode === 'confront'
                  ? `Challenge ${confrontSlot} with attached exhibits`
                  : `Run ${mode} using attached exhibits`
            }
            value={mode === 'ask' ? question : ''}
            disabled={mode !== 'ask'}
            onChange={(e) => onChangeQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
          />

          <div className="composer-bar">
            <div className="composer-tools">
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={pinOpen ? 'tool-btn active' : 'tool-btn'}
                      aria-label="Attach exhibits"
                      aria-expanded={pinOpen}
                    >
                      <Plus size={15} weight="regular" aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>
                  Attach exhibits
                </TooltipContent>
              </Tooltip>

              <Select
                value={mode}
                onValueChange={(next) => onChangeMode(next as InterviewMode)}
              >
                <SelectTrigger
                  size="sm"
                  className="tool-select border-0 shadow-none"
                  aria-label="Interview mode"
                >
                  <SelectValue>{MODE_LABELS[mode]}</SelectValue>
                </SelectTrigger>
                <SelectContent side="top" align="start" position="popper" className="archival-popover">
                  {modes.map((m) => (
                    <SelectItem key={m} value={m} className="text-xs">
                      {MODE_LABELS[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={stance}
                onValueChange={(next) => onChangeStance(next as Stance)}
              >
                <SelectTrigger
                  size="sm"
                  className="tool-select border-0 shadow-none"
                  aria-label="Interview stance"
                >
                  <SelectValue>{STANCE_LABELS[stance]}</SelectValue>
                </SelectTrigger>
                <SelectContent side="top" align="start" position="popper" className="archival-popover">
                  {(Object.keys(STANCE_LABELS) as Stance[]).map((s) => (
                    <SelectItem key={s} value={s} className="text-xs">
                      {STANCE_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className="btn-primary send-btn"
                  aria-label="Send"
                  disabled={!canSend}
                  onClick={onSend}
                >
                  <ArrowUp size={15} weight="bold" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6}>
                Send
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        className="archival-popover pin-popover-content"
        aria-label="Attach exhibits"
      >
        {cards.length > 0 ? (
          <div className="pin-popover-list">
            {cards.map((card) => {
              const id = `pin-${card.id}`;
              return (
                <label key={card.id} htmlFor={id} className="check-row">
                  <Checkbox
                    id={id}
                    checked={pinned.includes(card.id)}
                    onCheckedChange={() => onTogglePin(card.id)}
                    className="mt-0.5"
                  />
                  <span>{card.title}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground p-2">No exhibits collected yet.</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
