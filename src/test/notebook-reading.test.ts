import { afterEach, describe, expect, it, vi } from 'vitest';
import { getStoredReadingLayout, storeReadingLayout } from '@/lib/notebook-reading';
import { createInitialState, gameReducer } from '@/state/game-machine';

function browser(mobile: boolean, stored: string | null = null) {
  let value = stored;
  const getItem = vi.fn(() => value);
  const setItem = vi.fn((_key: string, next: string) => { value = next; });
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: mobile })));
  vi.stubGlobal('localStorage', { getItem, setItem });
  return { getItem, setItem };
}
afterEach(() => vi.unstubAllGlobals());

describe('mobile notebook reading preference', () => {
  it('starts open when missing, invalid, or a stale collapsed value', () => {
    for (const value of [null, 'garbage', 'collapsed', 'open']) {
      browser(true, value);
      expect(getStoredReadingLayout()).toBe('open');
    }
  });
  it('remembers deliberate expand and shrink after initialization', () => {
    const { setItem } = browser(true);
    let state = createInitialState(false, 'static', getStoredReadingLayout());
    state = gameReducer(state, { type: 'TOGGLE_SHEET_EXPANDED' });
    expect(state.panelLayout).toBe('sheet_expanded');
    storeReadingLayout(state.readingLayout);
    expect(getStoredReadingLayout()).toBe('sheet_expanded');
    expect(setItem).toHaveBeenCalledWith('empty-plinth:reading-layout', 'sheet_expanded');
    state = createInitialState(false, 'static', getStoredReadingLayout());
    state = gameReducer(state, { type: 'TOGGLE_SHEET_EXPANDED' });
    expect(state.panelLayout).toBe('open');
    storeReadingLayout(state.readingLayout);
    expect(getStoredReadingLayout()).toBe('open');
  });
  it('never reads or writes a desktop preference', () => {
    const { getItem, setItem } = browser(false, 'sheet_expanded');
    expect(getStoredReadingLayout()).toBe('open');
    storeReadingLayout('open');
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
  it('works with blocked storage and missing viewport APIs', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const denied = () => { throw new Error('Storage denied'); };
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied });
    expect(getStoredReadingLayout()).toBe('open');
    expect(() => storeReadingLayout('sheet_expanded')).not.toThrow();
    vi.stubGlobal('matchMedia', undefined);
    expect(getStoredReadingLayout()).toBe('open');
    expect(() => storeReadingLayout('sheet_expanded')).not.toThrow();
  });
  it('treats collapse as temporary rather than changing chosen reading size', () => {
    const initial = createInitialState(false, 'static', 'sheet_expanded');
    const collapsed = gameReducer(initial, { type: 'SET_PANEL_LAYOUT', layout: 'collapsed' });
    expect(collapsed.readingLayout).toBe('sheet_expanded');
    expect(gameReducer(collapsed, { type: 'NAVIGATE', route: 'evidence', resetScroll: false }).panelLayout).toBe('collapsed');
    expect(gameReducer(collapsed, { type: 'ESCAPE_PRESSED' }).panelLayout).toBe('collapsed');
    expect(gameReducer(collapsed, { type: 'NAVIGATE', route: 'evidence', resetScroll: true }).panelLayout).toBe('sheet_expanded');
    expect(gameReducer(collapsed, { type: 'SET_PANEL_LAYOUT', layout: collapsed.readingLayout }).panelLayout).toBe('sheet_expanded');
  });
});
