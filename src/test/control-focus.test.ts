import { describe, expect, it, vi } from 'vitest';
import { restoreFocusAfterRemoval } from '@/lib/control-focus';

function setup() {
  const body = {} as HTMLElement;
  const doc = { body, activeElement: null as Element | null };
  const control = { ownerDocument: doc, isConnected: true };
  const target = { isConnected: true, closest: vi.fn(() => null as Element | null), focus: vi.fn() };
  const resolveTarget = vi.fn(() => target as unknown as HTMLElement);
  const queue: (() => void)[] = [];
  const schedule = (callback: () => void) => queue.push(callback);
  const restore = () => restoreFocusAfterRemoval(control as unknown as HTMLElement, resolveTarget, schedule);
  const detach = () => { control.isConnected = false; doc.activeElement = body; };
  const focusControl = () => { doc.activeElement = control as unknown as Element; };
  return { doc, body, control, target, resolveTarget, queue, focusControl, detach, restore };
}

describe('focus ownership of a disappearing control', () => {
  it('restores only after a focused control disconnects, resolving the current destination at frame time', () => {
    const s = setup(); s.focusControl(); s.restore();
    expect(s.target.focus).not.toHaveBeenCalled();
    s.detach();
    const next = { ...s.target, focus: vi.fn() };
    s.resolveTarget.mockReturnValue(next as unknown as HTMLElement);
    s.queue[0]();
    expect(next.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(s.target.focus).not.toHaveBeenCalled();
  });

  it('never steals focus from another input before or after removal', () => {
    const s = setup(); s.doc.activeElement = {} as Element; s.restore();
    expect(s.queue).toHaveLength(0);
    s.focusControl(); s.restore(); s.detach(); s.doc.activeElement = {} as Element;
    s.queue[0](); expect(s.resolveTarget).not.toHaveBeenCalled();
  });

  it('does not move focus when a ref detaches without removing its control', () => {
    const s = setup(); s.focusControl(); s.restore(); s.doc.activeElement = s.body;
    s.queue[0](); expect(s.target.focus).not.toHaveBeenCalled();
  });

  it('never sends focus into a detached or inert fallback', () => {
    for (const inert of [true, false]) {
      const s = setup(); s.focusControl(); s.restore(); s.detach();
      s.target.isConnected = inert;
      s.target.closest.mockReturnValue(inert ? {} as Element : null);
      s.queue[0](); expect(s.target.focus).not.toHaveBeenCalled();
    }
  });
});
