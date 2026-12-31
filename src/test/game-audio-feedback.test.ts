import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CanvasHud } from '@/components/CanvasHud';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cueForAcceptedEvent, playCueSafely } from '@/lib/game-audio-feedback';
import { createInitialState, gameReducer, type GameEvent } from '@/state/game-machine';
import { sampleNotebook } from './notebook-fixture';

function fixture() {
  const notebook = sampleNotebook();
  notebook.slotOptions['1842-arthur'] = ['desk', 'alley', 'unknown'];
  notebook.cards.push({ id: 'door', title: 'Door record', text: '18:42', facts: [] });
  return gameReducer(createInitialState(), { type: 'ENGINE_READY', notebook });
}

describe('audio feedback follows effective recorded UI changes', () => {
  it('uses quiet click for changed draft choices, never a verified-placement reward', () => {
    let state = fixture();
    const apply = (event: GameEvent) => {
      const next = gameReducer(state, event);
      const cue = cueForAcceptedEvent(event, state, next);
      state = next;
      return cue;
    };
    expect(apply({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'unknown' })).toBeNull();
    expect(apply({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'desk' })).toBe('tab');
    expect(apply({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'desk' })).toBeNull();
    expect(apply({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'alley' })).toBe('tab');
    expect(apply({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'vault' })).toBeNull();
    expect(apply({ type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'unknown' })).toBe('tab');
    expect(apply({ type: 'SET_CONFRONT_SLOT', slot: '1842-arthur' })).toBe('tab');
    expect(apply({ type: 'SET_CONFRONT_SLOT', slot: '1842-arthur' })).toBeNull();
    expect(apply({ type: 'TOGGLE_FINDING', findingId: 'recovery' })).toBe('tab');
    expect(apply({ type: 'TOGGLE_FINDING', findingId: 'door' })).toBeNull();
    expect(apply({ type: 'TOGGLE_FINDING', findingId: 'nonexistent' })).toBeNull();
    expect(apply({ type: 'SET_QUESTION', question: 'What did you see?' })).toBeNull();
  });

  it('uses document handling only for actual evidence selection and attachment changes', () => {
    let state = fixture();
    const apply = (event: GameEvent) => {
      const next = gameReducer(state, event);
      const cue = cueForAcceptedEvent(event, state, next);
      state = next;
      return cue;
    };
    expect(apply({ type: 'SELECT_CARD', cardId: 'accession' })).toBeNull();
    expect(apply({ type: 'SELECT_CARD', cardId: 'door' })).toBe('paper');
    expect(apply({ type: 'SELECT_CARD', cardId: 'unknown' })).toBeNull();
    expect(apply({ type: 'PIN_CARDS', cardIds: ['accession', 'door', 'nonexistent'] })).toBe('paper');
    expect(apply({ type: 'PIN_CARDS', cardIds: ['accession', 'door'] })).toBeNull();
    expect(apply({ type: 'TOGGLE_PIN', cardId: 'nonexistent' })).toBeNull();
    expect(apply({ type: 'TOGGLE_PIN', cardId: 'door' })).toBe('paper');
    expect(apply({ type: 'UNPIN', cardId: 'door' })).toBeNull();
    expect(apply({ type: 'UNPIN', cardId: 'accession' })).toBe('paper');
    state = gameReducer(state, { type: 'NAVIGATE', route: 'witness' });
    expect(apply({ type: 'PIN_CARDS', cardIds: ['accession', 'door'] })).toBe('paper');
    expect(apply({ type: 'CLEAR_PINS', witnessId: 'arthur', expectedIds: ['accession', 'door'] })).toBe('paper');
    expect(apply({ type: 'CLEAR_PINS', witnessId: 'arthur', expectedIds: [] })).toBeNull();
  });

  it('does not reward closed edits, rejected witness selection, or duplicate choices', () => {
    const state = fixture();
    const cue = (before: typeof state, event: GameEvent) => cueForAcceptedEvent(event, before, gameReducer(before, event));
    expect(cue(state, { type: 'SELECT_WITNESS', witnessId: 'june' })).toBeNull();
    expect(cue(state, { type: 'SELECT_WITNESS', witnessId: 'arthur' })).toBeNull();
    expect(cue(state, { type: 'SELECT_WITNESS', witnessId: 'sato' })).toBe('tab');
    expect(cue(state, { type: 'SET_MODE', mode: 'ask' })).toBeNull();
    expect(cue(state, { type: 'SET_MODE', mode: 'reconstruct' })).toBe('tab');
    expect(cue(state, { type: 'SET_STANCE', stance: 'reassure' })).toBe('tab');
    const closed = { ...state, notebook: { ...state.notebook!, filed: true } };
    expect(cue(closed, { type: 'TOGGLE_PIN', cardId: 'accession' })).toBeNull();
    expect(cue(closed, { type: 'TOGGLE_FINDING', findingId: 'recovery' })).toBeNull();
    expect(cue(closed, { type: 'SET_DRAFT_SLOT', slot: '1842-arthur', value: 'desk' })).toBeNull();
  });

  it('isolates both synchronous and asynchronous optional audio failures', async () => {
    const thrower = vi.fn(() => { throw new Error('No audio device'); });
    const rejecter = vi.fn(() => Promise.reject(new Error('Audio decode failed')));
    expect(() => playCueSafely(thrower, 'send')).not.toThrow();
    expect(() => playCueSafely(rejecter, 'stamp')).not.toThrow();
    await Promise.resolve();
    expect(thrower).toHaveBeenCalledWith('send');
    expect(rejecter).toHaveBeenCalledWith('stamp');
  });

  it('exposes one accurately named mute toggle with stable accessible name and pressed state', () => {
    const render = (muted: boolean) => renderToStaticMarkup(createElement(TooltipProvider, {},
      createElement(CanvasHud, {
        route: 'establishing', modelHealth: 'online', modelMessage: 'Minico ready',
        renderMode: 'static', renderReason: '', muted, progressMessage: '',
        onToggleMute: vi.fn(), onSetRenderMode: vi.fn(),
      }),
    ));
    for (const muted of [true, false]) {
      const toggle = render(muted).match(/<button[^>]*id="sound-toggle"[^>]*>/)?.[0];
      expect(toggle).toContain('aria-label="Mute game audio"');
      expect(toggle).toContain(`aria-pressed="${muted}"`);
    }
  });

});
