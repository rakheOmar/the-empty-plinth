import type { ReadingLayout } from '@/types/game';

const KEY = 'empty-plinth:reading-layout';
const MOBILE = '(max-width: 767px)';

export function getStoredReadingLayout(): ReadingLayout {
  try {
    return matchMedia(MOBILE).matches && localStorage.getItem(KEY) === 'sheet_expanded' ? 'sheet_expanded' : 'open';
  } catch { return 'open'; }
}

export function storeReadingLayout(layout: ReadingLayout): void {
  try {
    if (matchMedia(MOBILE).matches) localStorage.setItem(KEY, layout);
  } catch {}
}
