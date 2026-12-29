import type { KeyboardEvent, RefObject } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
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
      <ToggleGroup
        type="single"
        value={witness}
        onValueChange={(next) => {
          if (next) onSelectWitness(next as WitnessId);
        }}
        className="witness-strip w-full"
        aria-label="Witnesses"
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
              <span className="witness-pill-name">{w.title.split(' ')[0]}</span>
              {!w.available ? (
                <span className="lock-ic" aria-hidden="true">
                  <Lock size={12} weight="regular" aria-hidden="true" />
                </span>
              ) : isSelected ? (
                <span className="seated-dot" title="Seated" aria-hidden="true" />
              ) : null}
            </ToggleGroupItem>
          );

          if (!w.available) {
            return (
              <Tooltip key={w.id}>
                <TooltipTrigger asChild>
                  <span className="witness-pill-wrap">{item}</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Inspect the locker key register or ask Arthur first
                </TooltipContent>
              </Tooltip>
            );
          }

          return item;
        })}
      </ToggleGroup>

      {notebook?.offered && witness === 'june' && (
        <Card size="sm" className="archival-surface-card mb-2.5 ring-0">
          <CardContent className="p-3">
            <p className="m-0 text-[12.5px] leading-[1.45] text-[#171716]">
              June offers a signed correction in exchange for keeping her name out of the public report.
            </p>
            <div className="btn-row">
              <Button
                type="button"
                size="sm"
                className="flex-1"
                disabled={busy}
                onClick={onRequestAccept}
              >
                Accept
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="flex-1"
                disabled={busy}
                onClick={onRequestDecline}
              >
                Decline
              </Button>
            </div>
          </CardContent>
        </Card>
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
            <Button
              key={q}
              type="button"
              variant="ghost"
              className="starter-q h-auto justify-between whitespace-normal"
              disabled={interviewBusy || busy || !notebook}
              onClick={() => onAskStarter(q)}
            >
              <span>{q}</span>
              <CaretRight size={14} weight="regular" aria-hidden="true" />
            </Button>
          ))}
        </div>
      )}

      {canRetry && (
        <div className="btn-row">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={interviewBusy}
            onClick={onRetry}
          >
            <ArrowClockwise size={13} weight="regular" aria-hidden="true" />
            <span>Retry once</span>
          </Button>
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
  interviewBusy: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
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
  interviewBusy,
  inputRef,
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
  const lastTurn = (notebook?.transcript[witness] ?? []).at(-1);
  const captionText = lastTurn?.answer || lastTurn?.line || '';

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) onSend();
    }
  };

  return (
    <div className="floating-composer-wrap" role="region" aria-label={`Ask ${firstName}`}>
      {(interviewBusy || captionText) && (
        <div className="live-caption" aria-live="polite">
          <DitherAvatar id={witness} size={22} />
          {interviewBusy ? (
            <div className="typing-dots caption-dots" role="status" aria-label="Thinking">
              <i />
              <i />
              <i />
            </div>
          ) : (
            <p className="live-caption-text">
              <span className="live-caption-name">{firstName}</span>
              <span>{captionText}</span>
            </p>
          )}
        </div>
      )}

      {pinChips.length > 0 && (
        <div className="floating-pin-chips" aria-label="Attached exhibits">
          {pinChips.map((chip) => (
            <Badge key={chip.id} variant="secondary" asChild className="floating-chip">
              <button
                type="button"
                aria-label={`Detach ${chip.title}`}
                onClick={() => onUnpin(chip.id)}
              >
                <span>{chip.title}</span>
                <X size={10} weight="bold" aria-hidden="true" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <Popover open={pinOpen} onOpenChange={onSetPinOpen}>
        <PopoverAnchor asChild>
          <div className="composer-pill">
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={pinOpen ? 'pill-plus-btn active' : 'pill-plus-btn'}
                    aria-label="Attach exhibits or switch mode"
                    aria-expanded={pinOpen}
                  >
                    <Plus size={18} weight="regular" aria-hidden="true" />
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={8}>
                Exhibits, mode &amp; stance
              </TooltipContent>
            </Tooltip>

            <input
              ref={inputRef}
              id="question"
              type="text"
              className="pill-input"
              aria-label={`Question for ${firstName}`}
              placeholder={
                mode === 'ask'
                  ? `Ask ${firstName}…`
                  : mode === 'confront'
                    ? `Confront ${confrontSlot} with attached exhibits`
                    : `Run ${MODE_LABELS[mode].toLowerCase()} with attached exhibits`
              }
              value={mode === 'ask' ? question : ''}
              disabled={mode !== 'ask'}
              onChange={(e) => onChangeQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
            />

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  className={canSend ? 'pill-send-btn ready' : 'pill-send-btn'}
                  aria-label="Send"
                  disabled={!canSend}
                  onClick={onSend}
                >
                  <ArrowUp size={16} weight="bold" aria-hidden="true" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={8}>
                Send
              </TooltipContent>
            </Tooltip>
          </div>
        </PopoverAnchor>

        <PopoverContent
          side="top"
          align="start"
          sideOffset={10}
          className="archival-popover pill-popover-content"
          aria-label="Interview options and exhibits"
        >
          <div className="pill-popover-controls">
            <label className="pill-control-field">
              <span>Mode</span>
              <Select value={mode} onValueChange={(next) => onChangeMode(next as InterviewMode)}>
                <SelectTrigger size="sm" className="tool-select w-full border-0 shadow-none" aria-label="Interview mode">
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
            </label>
            <label className="pill-control-field">
              <span>Stance</span>
              <Select value={stance} onValueChange={(next) => onChangeStance(next as Stance)}>
                <SelectTrigger size="sm" className="tool-select w-full border-0 shadow-none" aria-label="Interview stance">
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
            </label>
          </div>

          <Separator className="my-2 bg-black/10" />

          <div className="pill-popover-label">Attach exhibits</div>
          {cards.length > 0 ? (
            <ScrollArea className="max-h-[190px]">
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
            </ScrollArea>
          ) : (
            <p className="p-2 text-xs text-muted-foreground">No exhibits collected yet.</p>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
