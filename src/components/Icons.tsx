import {
  ArrowClockwise,
  ArrowUp,
  CaretRight,
  ChatCircle,
  Check,
  Clock,
  Columns,
  Desk,
  FileText,
  Lock,
  MagnifyingGlass,
  Plus,
  SealCheck,
  SpeakerHigh,
  SpeakerSlash,
  SquaresFour,
  User,
  X,
} from '@phosphor-icons/react';
import type { NavRoute } from '@/types/game';

/**
 * Custom rounded-corner sidebar collapse icon (product design rule 4.2a:
 * avoid sharp corners on the collapsed-sidebar glyph).
 */
export function SidebarCollapseIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      stroke="currentColor"
      strokeWidth={17}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x={32} y={44} width={192} height={168} rx={36} />
      <path d="M96 44v168" />
    </svg>
  );
}

export function NavIcon({ route, active }: { route: NavRoute; active: boolean }) {
  const weight = active ? 'duotone' : 'regular';
  const size = 15;
  switch (route) {
    case 'establishing':
      return <Desk size={size} weight={weight} aria-hidden="true" />;
    case 'leads':
      return <MagnifyingGlass size={size} weight={weight} aria-hidden="true" />;
    case 'evidence':
      return <FileText size={size} weight={weight} aria-hidden="true" />;
    case 'board':
      return <SquaresFour size={size} weight={weight} aria-hidden="true" />;
    case 'witness':
      return <ChatCircle size={size} weight={weight} aria-hidden="true" />;
    case 'compare':
      return <Columns size={size} weight={weight} aria-hidden="true" />;
    case 'timeline':
      return <Clock size={size} weight={weight} aria-hidden="true" />;
    case 'report':
      return <SealCheck size={size} weight={weight} aria-hidden="true" />;
    case 'cast':
      return <User size={size} weight={weight} aria-hidden="true" />;
  }
}

export {
  ArrowClockwise,
  ArrowUp,
  CaretRight,
  Check,
  Lock,
  Plus,
  SpeakerHigh,
  SpeakerSlash,
  X,
};
