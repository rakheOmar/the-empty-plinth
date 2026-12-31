import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ModelHealthState, NavRoute, RenderMode } from '@/types/game';
import { SpeakerHigh, SpeakerSlash } from '@/components/Icons';

export interface CanvasHudProps {
  route: NavRoute;
  modelHealth: ModelHealthState;
  modelMessage: string;
  onModelClick?: () => void;
  renderMode: RenderMode;
  renderReason: string;
  muted: boolean;
  progressMessage: string;
  operationControl?: ReactNode;
  onToggleMute: () => void;
  onSetRenderMode: (mode: RenderMode) => void;
}

export function CanvasHud({
  route,
  modelHealth,
  modelMessage,
  onModelClick,
  renderMode,
  renderReason,
  muted,
  progressMessage,
  operationControl,
  onToggleMute,
  onSetRenderMode,
}: CanvasHudProps) {
  const muteLabel = muted ? 'Unmute game audio' : 'Mute game audio';
  const isStill = renderMode === 'static';
  const hasProgress = progressMessage.length > 0;
  const recoveryNote = !isStill || hasProgress || !renderReason || renderReason === 'Still view'
    ? null
    : renderReason === 'Static view' ? 'Switched to still for smoother rendering'
    : renderReason === 'WebGL context lost' ? '3D interrupted, waiting to restore'
    : '3D unavailable · choose 3D to retry';
  const showStillNote = isStill && route === 'witness';
  const contextVisible = showStillNote || hasProgress || Boolean(recoveryNote);

  return (
    <section
      className="canvas-hud"
      aria-label="Scene controls"
      data-context={contextVisible}
      data-progress={hasProgress}
      data-recovery={Boolean(recoveryNote)}
    >
      <div className="hud-main">
        {onModelClick ? (
          <Button variant="ghost" className="hud-pill status" id="model-pill" data-health={modelHealth}
            aria-haspopup="dialog" onClick={onModelClick}>
            <i className={`status-dot ${modelHealth}`} id="model-dot" aria-hidden="true" />
            <span id="model-text">{modelMessage}</span>
          </Button>
        ) : (
        <div className="hud-pill status" id="model-pill" role="status" data-health={modelHealth} title={modelMessage}>
          <i className={`status-dot ${modelHealth}`} id="model-dot" aria-hidden="true" />
          <span className="hud-readout">
            <span id="model-text" className="model-status-text">{modelMessage}</span>
          </span>
        </div>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hud-pill hud-icon-btn"
              id="sound-toggle"
              aria-label="Mute game audio"
              aria-pressed={muted}
              onClick={onToggleMute}
            >
              {muted ? <SpeakerSlash size={17} weight="regular" aria-hidden="true" /> : <SpeakerHigh size={17} weight="regular" aria-hidden="true" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>{muteLabel}</TooltipContent>
        </Tooltip>

        <ToggleGroup
          type="single"
          spacing={1}
          value={renderMode}
          className="hud-seg"
          aria-label="Render mode"
        >
          <ToggleGroupItem value="3d" id="mode-3d" className="hud-seg-item" title="Live 3D scene" onClick={() => onSetRenderMode('3d')}>3D</ToggleGroupItem>
          <ToggleGroupItem value="static" id="mode-static" className="hud-seg-item" title="Fixed-camera still; cancel pending 3D" onClick={() => onSetRenderMode('static')}>Still</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="hud-context" data-visible={contextVisible}>
        {showStillNote && <span className="hud-scene-note">Archive still, not a live witness</span>}
        {recoveryNote && <span className="hud-recovery-note" title={renderReason}>{recoveryNote}</span>}
        <div className="stage-progress" id="render-progress" role="status" aria-live="polite" aria-atomic="true">
          {progressMessage}
        </div>
      </div>
      {operationControl && <div className="hud-operation">{operationControl}</div>}
    </section>
  );
}
