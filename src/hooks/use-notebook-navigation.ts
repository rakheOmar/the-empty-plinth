import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { routeForShortcut } from '@/lib/constants';
import type { SoundName } from '@/lib/sound';
import type { GameEvent, GameMachineState } from '@/state/game-machine';
import type { NavRoute } from '@/types/game';

interface NavigationProps {
  state: GameMachineState;
  stateRef: RefObject<GameMachineState>;
  panelRef: RefObject<HTMLElement | null>;
  dispatch: (event: GameEvent) => boolean;
  play: (name: SoundName) => void;
}

export function useNotebookNavigation({ state, stateRef, panelRef, dispatch, play }: NavigationProps) {
  const previous = useRef({
    route: state.route, witness: state.witness, reset: state.scrollResetToken, status: state.asyncStatus,
  });
  const followInterview = useRef(true);
  const pendingFocus = useRef(0);

  const focusPanel = useCallback(() => {
    if (pendingFocus.current) cancelAnimationFrame(pendingFocus.current);
    pendingFocus.current = requestAnimationFrame(() => {
      pendingFocus.current = 0;
      panelRef.current?.focus({ preventScroll: true });
    });
  }, [panelRef]);

  useEffect(() => () => {
    if (pendingFocus.current) cancelAnimationFrame(pendingFocus.current);
  }, []);

  const navigate = useCallback((route: NavRoute, focus = false) => {
    if (route !== stateRef.current.route) play('tab');
    dispatch({ type: 'NAVIGATE', route, resetScroll: focus });
    if (focus) focusPanel();
  }, [dispatch, focusPanel, play, stateRef]);

  const advanceIntro = useCallback(() => {
    const step = stateRef.current.introStep;
    if (step === null) return;
    play(step === 1 ? 'token' : 'paper');
    dispatch({ type: 'INTRO_NEXT' });
    focusPanel();
  }, [dispatch, focusPanel, play, stateRef]);

  const skipIntro = useCallback(() => {
    if (stateRef.current.introStep === null) return;
    play('paper');
    dispatch({ type: 'INTRO_SKIP' });
    focusPanel();
  }, [dispatch, focusPanel, play, stateRef]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const trackScroll = () => {
      if (stateRef.current.route === 'witness') followInterview.current = panel.scrollHeight - panel.clientHeight - panel.scrollTop < 72;
    };
    panel.addEventListener('scroll', trackScroll, { passive: true });
    return () => panel.removeEventListener('scroll', trackScroll);
  }, [panelRef, stateRef]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const old = previous.current;
    previous.current = { reset: state.scrollResetToken, route: state.route, witness: state.witness, status: state.asyncStatus };
    const reset = old.reset !== state.scrollResetToken || old.route !== state.route ||
      state.route === 'witness' && old.witness !== state.witness;
    const sent = state.asyncStatus === 'interviewing' && old.status !== 'interviewing';
    if (reset) {
      panel.scrollTop = 0;
      followInterview.current = panel.scrollHeight - panel.clientHeight < 72;
    } else if (state.route === 'witness' && (sent || followInterview.current)) {
      panel.scrollTop = panel.scrollHeight;
      followInterview.current = true;
    }
  }, [panelRef, state.scrollResetToken, state.route, state.witness, state.notebook?.transcript, state.asyncStatus]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = stateRef.current;
      if (event.defaultPrevented || event.isComposing || event.repeat || current.confirmModal !== null) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="option"], [role="menu"], [role="menuitem"], [role="dialog"], [data-slot="popover-content"]')) return;
      const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
      const route = plain && event.key !== '0' ? routeForShortcut(event.key) : undefined;
      if (route) {
        event.preventDefault();
        navigate(route, true);
        return;
      }
      if (plain && event.key === 'Enter' && current.route === 'establishing' && current.introStep !== null) {
        if (target?.closest('button, a, [role="button"]')) return;
        event.preventDefault();
        advanceIntro();
        return;
      }
      if (plain && (event.key === 'Escape' || event.key === '0')) {
        if (current.pinOpen) {
          event.preventDefault();
          dispatch({ type: 'SET_PIN_OPEN', open: false });
        } else if (event.key === 'Escape' && current.introStep !== null) {
          event.preventDefault();
          skipIntro();
        } else if (current.route !== 'establishing') {
          event.preventDefault();
          play('tab');
          dispatch({ type: 'ESCAPE_PRESSED' });
          focusPanel();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceIntro, dispatch, focusPanel, navigate, play, skipIntro, stateRef]);

  return { navigate, advanceIntro, skipIntro };
}
