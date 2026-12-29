import type { HoverTooltipState } from '@/types/game';

export interface DeskTooltipProps {
  tooltip: HoverTooltipState | null;
}

export function DeskTooltip({ tooltip }: DeskTooltipProps) {
  const side = tooltip && typeof window !== 'undefined' && tooltip.x > window.innerWidth - 230 ? 'left' : 'right';
  return (
    <div
      id="desk-tooltip"
      className={tooltip ? 'desk-tooltip visible' : 'desk-tooltip'}
      data-side={side}
      style={tooltip ? { left: `${tooltip.x}px`, top: `clamp(20px, ${tooltip.y}px, calc(100dvh - 20px))` } : undefined}
      aria-hidden="true"
    >
      {tooltip?.label ?? ''}
    </div>
  );
}
