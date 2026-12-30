import { useCallback, useRef, useState } from 'react';
import { getStoredMute } from '@/lib/sound';
import { getStoredReadingLayout, storeReadingLayout } from '@/lib/notebook-reading';
import { createInitialState, gameReducer, type GameEvent } from './game-machine';

export function useGameState() {
  const [state, setState] = useState(() => createInitialState(getStoredMute(), 'static', getStoredReadingLayout()));
  const stateRef = useRef(state);

  // Dispatch is an admission decision, not a delayed notification. React still batches rendering.
  const dispatch = useCallback((event: GameEvent) => {
    const current = stateRef.current;
    const next = gameReducer(current, event);
    if (next === current) return false;
    stateRef.current = next;
    setState(next);
    if (event.type === 'TOGGLE_SHEET_EXPANDED') storeReadingLayout(next.readingLayout);
    return true;
  }, []);

  return { state, stateRef, dispatch };
}
