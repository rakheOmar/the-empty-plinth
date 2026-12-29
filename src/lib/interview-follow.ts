import type { WitnessId } from '@/types/game';

interface RecordCursor {
  witness: WitnessId;
  count: number;
}
interface VerticalBounds {
  top: number;
  bottom: number;
}

export function arrivingRecordIndex(previous: RecordCursor, current: RecordCursor): number {
  return previous.witness === current.witness && current.count > previous.count ? current.count - 1 : -1;
}

export function followsRecord(viewport: VerticalBounds, record: VerticalBounds | null): boolean {
  return record === null || record.bottom <= viewport.bottom + 72;
}

export function fullyVisibleRecord(viewport: VerticalBounds, record: VerticalBounds): boolean {
  return record.top >= viewport.top && record.bottom <= viewport.bottom;
}

export function scrollForRecord(
  scrollTop: number, maximumScroll: number, viewport: VerticalBounds, record: VerticalBounds,
): number {
  if (fullyVisibleRecord(viewport, record)) return scrollTop;
  return Math.max(0, Math.min(maximumScroll, scrollTop + record.top - viewport.top - 8));
}

export function responseArrivalAction(
  arrived: boolean, panelVisible: boolean, following: boolean, recordVisible: boolean, actionFocused: boolean,
): 'none' | 'follow' | 'notify' {
  if (!arrived) return 'none';
  return panelVisible && !actionFocused && (following || recordVisible) ? 'follow' : 'notify';
}
