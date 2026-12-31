import { describe, expect, it } from 'vitest';
import { presentationFor } from '@/hooks/use-game-runtime';
import { createInitialState } from '@/state/game-machine';

describe('game runtime stage presentation', () => {
  it('pauses decorative motion for the three introduction screens only', () => {
    const initial = createInitialState();
    for (const introStep of [0, 1, 2] as const) {
      const presentation = presentationFor({ ...initial, route: 'establishing', introStep });
      expect(presentation.introMotionPaused).toBe(true);
      expect(presentation.character).toBe(introStep < 2 ? null : 'arthur');
    }
    expect(presentationFor({ ...initial, route: 'establishing', introStep: null })).toMatchObject({
      introMotionPaused: false,
      character: 'arthur',
    });
    for (const route of ['leads', 'witness', 'cast'] as const) {
      expect(presentationFor({ ...initial, route, introStep: 2 }).introMotionPaused).toBe(false);
    }
  });
});
