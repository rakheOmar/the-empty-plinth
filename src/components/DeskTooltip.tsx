import type { HoverTooltipState } from '@/types/game';

export interface DeskTooltipProps {
  tooltip: HoverTooltipState | null;
}

export function DeskTooltip({ tooltip }: DeskTooltipProps) {
  return (
    <div
      id="desk-tooltip"
      className={tooltip ? 'desk-tooltip visible' : 'desk-tooltip'}
      style={tooltip ? { left: `${tooltip.x}px`, top: `${tooltip.y}px` } : undefined}
      aria-hidden="true"
    >
      {tooltip?.label ?? ''}
    </div>
  );
}
