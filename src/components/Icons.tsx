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
  SidebarSimple,
  SpeakerHigh,
  SpeakerSlash,
  SquaresFour,
  User,
  X,
} from '@phosphor-icons/react';
import type { NavRoute } from '@/types/game';

export function SidebarCollapseIcon({ size = 16, className }: { size?: number; className?: string }) {
  return <SidebarSimple size={size} weight="fill" aria-hidden="true" className={className} />;
}

export function NavIcon({ route, active }: { route: NavRoute; active: boolean }) {
  const size = 15;
  switch (route) {
    case 'establishing':
      return <Desk size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'leads':
      return <MagnifyingGlass size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'evidence':
      return <FileText size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'board':
      return <SquaresFour size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'witness':
      return <ChatCircle size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'compare':
      return <Columns size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'timeline':
      return <Clock size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'report':
      return <SealCheck size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
    case 'cast':
      return <User size={size} weight="fill" data-active={active || undefined} aria-hidden="true" />;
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
