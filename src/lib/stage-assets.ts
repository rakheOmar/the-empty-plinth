import type { AnchorId } from '@/types/game';
import { NAV_ROUTES } from '@/lib/constants';

export const ANCHOR_NAMES = NAV_ROUTES.filter((id): id is AnchorId => id !== 'cast');

export const ANCHOR_LABELS: Partial<Record<AnchorId, string>> = {
  leads: 'File tray · Leads',
  evidence: 'Evidence tray',
  board: 'Reconstruction board',
  witness: 'Witness chair · Interview',
  compare: 'Binder · Witness passes',
  timeline: 'Log device · Timeline',
  report: 'Clipboard · Report',
};

const ANCHOR_ALIASES: Record<string, AnchorId> = {
  plunger: 'timeline',
  witness_chair: 'witness',
};

const MATCH_NAMES = [...Object.keys(ANCHOR_ALIASES), ...ANCHOR_NAMES];

export function isAnchorId(id: string): id is AnchorId {
  return (ANCHOR_NAMES as readonly string[]).includes(id);
}

export function assetURL(path: string): string {
  // The authoring manifest calls its output folder runtime; Vite serves those files under cast.
  return '/cast/' + path.replace(/^runtime\//, '');
}

export function parseAnchorName(name = ''): AnchorId | null {
  const n = name.toLowerCase();
  for (const id of MATCH_NAMES) {
    if (n === 'anchor_' + id || n.startsWith('anchor_' + id + '.') || n.startsWith('anchor_' + id + '_')) {
      return ANCHOR_ALIASES[id] ?? (id as AnchorId);
    }
  }
  return null;
}
