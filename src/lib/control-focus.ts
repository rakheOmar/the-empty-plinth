export function restoreFocusAfterRemoval(
  control: HTMLElement,
  resolveTarget: () => HTMLElement | null,
  schedule: (callback: () => void) => unknown = requestAnimationFrame,
): void {
  const doc = control.ownerDocument;
  if (doc.activeElement !== control) return;
  schedule(() => {
    if (control.isConnected || doc.activeElement && doc.activeElement !== doc.body) return;
    const target = resolveTarget();
    if (target?.isConnected && !target.closest('[inert]')) target.focus({ preventScroll: true });
  });
}
