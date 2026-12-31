import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { FIRST_LEAD_SEARCH_ID, routeForShortcut } from '@/lib/constants';
import type { SoundName } from '@/lib/sound';
import type { GameEvent, GameMachineState } from '@/state/game-machine';
import type { LeadDiscovery, NavRoute, ReferralPassCue } from '@/types/game';

interface NavigationProps {
  state: GameMachineState;
  stateRef: RefObject<GameMachineState>;
  panelRef: RefObject<HTMLElement | null>;
  dispatch: (event: GameEvent) => boolean;
  play: (name: SoundName) => void;
}

export function useNotebookNavigation({ state, stateRef, panelRef, dispatch, play }: NavigationProps) {
  const previous = useRef({
    route: state.route, witness: state.witness, reset: state.scrollResetToken,
  });
  const pendingFocus = useRef<{ reset: number; route: NavRoute; targetId?: string } | null>(null);

  const dispatchWithFocus = useCallback((event: GameEvent, targetId?: string) => {
    const previousRequest = pendingFocus.current;
    const route = event.type === 'NAVIGATE' ? event.route : event.type === 'REVIEW_REFERRAL_PASS' ? 'compare' : event.type === 'ESCAPE_PRESSED' ? 'establishing' : stateRef.current.route;
    pendingFocus.current = { reset: stateRef.current.scrollResetToken + 1, route, targetId };
    const accepted = dispatch(event);
    if (!accepted) pendingFocus.current = previousRequest;
    return accepted;
  }, [dispatch, stateRef]);

  const navigate = useCallback((route: NavRoute, focus = false, targetId?: string) => {
    if (route !== stateRef.current.route) play('tab');
    const event: GameEvent = { type: 'NAVIGATE', route, resetScroll: focus };
    if (focus) dispatchWithFocus(event, targetId);
    else dispatch(event);
  }, [dispatch, dispatchWithFocus, play, stateRef]);

  const reviewReferralPass = useCallback((discovery: LeadDiscovery, expected: ReferralPassCue) => {
    if (dispatchWithFocus({ type: 'REVIEW_REFERRAL_PASS', discovery, expected })) play('tab');
  }, [dispatchWithFocus, play]);

  const advanceIntro = useCallback(() => {
    const step = stateRef.current.introStep;
    if (step === null) return;
    if (step === 2) {
      navigate('leads', true, FIRST_LEAD_SEARCH_ID);
      return;
    }
    play(step === 1 ? 'token' : 'paper');
    dispatchWithFocus({ type: 'INTRO_NEXT' });
  }, [dispatchWithFocus, navigate, play, stateRef]);

  const skipIntro = useCallback(() => {
    if (stateRef.current.introStep === null) return;
    play('paper');
    dispatchWithFocus({ type: 'INTRO_SKIP' });
  }, [dispatchWithFocus, play, stateRef]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const old = previous.current;
    previous.current = { reset: state.scrollResetToken, route: state.route, witness: state.witness };
    const reset = old.reset !== state.scrollResetToken || old.route !== state.route ||
      state.route === 'witness' && old.witness !== state.witness;
    if (reset) {
      panel.scrollTop = 0;
      // On short screens the whole notebook scrolls, including the composer.
      const notebook = panel.closest('.workbench');
      if (notebook) notebook.scrollTop = 0;
    }

    const request = pendingFocus.current;
    if (!request || state.scrollResetToken < request.reset) return;
    pendingFocus.current = null;
    if (state.scrollResetToken !== request.reset || state.route !== request.route) return;
    if (panel.closest('[inert]')) {
      document.getElementById('reopen-panel')?.focus({ preventScroll: true });
      return;
    }
    const target = request.targetId ? document.getElementById(request.targetId) : null;
    if (!target || !panel.contains(target)) {
      panel.focus({ preventScroll: true });
      return;
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [panelRef, state.scrollResetToken, state.route, state.witness]);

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
          dispatchWithFocus({ type: 'ESCAPE_PRESSED' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceIntro, dispatch, dispatchWithFocus, navigate, play, skipIntro, stateRef]);

  return { navigate, advanceIntro, skipIntro, reviewReferralPass };
}
