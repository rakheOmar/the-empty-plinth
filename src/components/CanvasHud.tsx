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
        <span className="hud-pill status" id="model-pill" role="status">
          <i className={dotClass} id="model-dot" aria-hidden="true" />
          <span id="model-text">{modelMessage}</span>
        </span>
        <button
          type="button"
          className="hud-pill hud-icon-btn"
          id="sound-toggle"
          title={muteLabel}
          aria-label={muteLabel}
          aria-pressed={muted}
          onClick={onToggleMute}
        >
          {muted ? (
            <SpeakerSlash size={14} weight="regular" aria-hidden="true" />
          ) : (
            <SpeakerHigh size={14} weight="regular" aria-hidden="true" />
          )}
        </button>
        <div className="hud-seg" role="group" aria-label="Render mode">
          <button
            type="button"
            id="mode-3d"
            aria-pressed={renderMode === '3d'}
            onClick={() => onSetRenderMode('3d')}
          >
            3D
          </button>
          <button
            type="button"
            id="mode-static"
            aria-pressed={renderMode === 'static'}
            onClick={() => onSetRenderMode('static')}
          >
            Still
          </button>
        </div>
      </div>
      <div className="stage-progress" id="render-progress" role="status" aria-live="polite">
        {progressMessage}
      </div>
    </>
  );
}
