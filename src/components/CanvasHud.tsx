import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ModelHealthState, RenderMode } from '@/types/game';
import { SpeakerHigh, SpeakerSlash } from '@/components/Icons';

export interface CanvasHudProps {
  modelHealth: ModelHealthState;
  modelMessage: string;
  renderMode: RenderMode;
  muted: boolean;
  progressMessage: string;
  onToggleMute: () => void;
  onSetRenderMode: (mode: RenderMode) => void;
}

export function CanvasHud({
  modelHealth,
  modelMessage,
  renderMode,
  muted,
  progressMessage,
  onToggleMute,
  onSetRenderMode,
}: CanvasHudProps) {
  const dotClass =
    'status-dot' +
    (modelHealth === 'online' ? ' online' : modelHealth === 'busy' ? ' busy' : '');
  const muteLabel = muted ? 'Unmute sound effects' : 'Mute sound effects';

  return (
    <>
      <div className="canvas-hud">
        <Badge
          variant="secondary"
          className="hud-pill status"
          id="model-pill"
          role="status"
        >
          <i className={dotClass} id="model-dot" aria-hidden="true" />
          <span id="model-text">{modelMessage}</span>
        </Badge>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hud-pill hud-icon-btn"
              id="sound-toggle"
              aria-label={muteLabel}
              aria-pressed={muted}
              onClick={onToggleMute}
            >
              {muted ? (
                <SpeakerSlash size={14} weight="regular" aria-hidden="true" />
              ) : (
                <SpeakerHigh size={14} weight="regular" aria-hidden="true" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {muteLabel}
          </TooltipContent>
        </Tooltip>

        <ToggleGroup
          type="single"
          spacing={0}
          value={renderMode}
          onValueChange={(next) => {
            if (next === '3d' || next === 'static') onSetRenderMode(next);
          }}
          className="hud-seg"
          aria-label="Render mode"
        >
          <ToggleGroupItem value="3d" id="mode-3d" className="hud-seg-item">
            3D
          </ToggleGroupItem>
          <ToggleGroupItem value="static" id="mode-static" className="hud-seg-item">
            Still
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="stage-progress" id="render-progress" role="status" aria-live="polite">
        {progressMessage}
      </div>
    </>
  );
}
