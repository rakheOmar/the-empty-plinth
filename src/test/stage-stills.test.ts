import { describe, expect, it, vi } from 'vitest';
import { createStillSwap, stillFrames } from '@/lib/stage-stills';

function frame(visible = false, initialSrc = '') {
  let src = initialSrc;
  const classes = new Set<string>(visible ? ['visible'] : []);
  const attrs = new Map<string, string>();
  const requests: string[] = [];
  const image = {
    onload: null as (() => void) | null,
    onerror: null as (() => void) | null,
    get src() { return src },
    set src(path: string) { src = path; requests.push(path) },
    alt: '', complete: false, naturalWidth: 0, currentSrc: '',
    getAttribute(name: string) { return name === 'src' ? src : attrs.get(name) ?? null },
    setAttribute(name: string, value: string) { attrs.set(name, value) },
    removeAttribute(name: string) { attrs.delete(name) },
    classList: {
      contains: (name: string) => classes.has(name), add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name), toggle: (name: string, yes: boolean) => yes ? classes.add(name) : classes.delete(name),
    },
  };
  return { image, requests, classes, attrs, dom: image as unknown as HTMLImageElement };
}

function setup(reduced = false) {
  const first = frame(true, '/fallback/establishing.webp');
  const second = frame();
  return { first, second, swap: createStillSwap([first.dom, second.dom], () => reduced) };
}

describe('witness-specific still fallback', () => {
  it('requests only the selected neutral witness frame first, then a generic chair, then the desk', () => {
    for (const witness of ['arthur', 'june', 'sato'] as const) {
      expect(stillFrames('witness', witness).map(item => item.path)).toEqual([
        `/fallback/witness-${witness}-neutral.webp`, '/fallback/witness.webp', '/fallback/establishing.webp',
      ]);
    }
    expect(stillFrames('witness', 'tom').map(item => item.path)).toEqual(['/fallback/witness.webp', '/fallback/establishing.webp']);
    expect(stillFrames('board', 'june').map(item => item.path)).toEqual(['/fallback/board.webp', '/fallback/establishing.webp']);
    expect(stillFrames('establishing', 'arthur')).toHaveLength(1);
  });

  it('does not refetch the same witness in repeated presentations, even while loading', () => {
    const { first, second, swap } = setup(true);
    for (let i = 0; i < 50; i++) swap.show(stillFrames('witness', 'arthur'));
    expect(second.requests).toEqual(['/fallback/witness-arthur-neutral.webp']);
    second.image.onload?.();
    expect(second.classes.has('visible')).toBe(true);
    expect(second.classes.has('instant')).toBe(true);
    expect(first.classes.has('visible')).toBe(false);
    expect(second.image.alt).toContain('Arthur Bell');
    expect(first.attrs.get('aria-hidden')).toBe('true');
    expect(second.attrs.has('aria-hidden')).toBe(false);
    swap.show(stillFrames('witness', 'arthur'));
    expect(second.requests).toHaveLength(1);
  });

  it('cuts both layers when changing between desk and witness subjects, only after a safe incoming frame loads', () => {
    const { first, second, swap } = setup();
    swap.show(stillFrames('witness', 'arthur'));
    expect(first.classes.has('visible')).toBe(true);
    expect(second.classes.has('instant')).toBe(true);
    expect(second.classes.has('visible')).toBe(false);
    second.image.onload?.();
    expect(first.classes.has('instant')).toBe(true);
    expect(second.classes.has('instant')).toBe(true);
    expect(first.classes.has('visible')).toBe(false);
    expect(second.classes.has('visible')).toBe(true);
    swap.show(stillFrames('witness', 'june'));
    expect(second.classes.has('visible')).toBe(false);
    expect(second.attrs.get('aria-hidden')).toBe('true');
    first.image.onload?.();
    expect(first.classes.has('instant')).toBe(true);
    expect(second.classes.has('instant')).toBe(true);
    expect(first.image.alt).toContain('June Bell');
    swap.show(stillFrames('evidence', 'june'));
    second.image.onload?.();
    expect(first.classes.has('instant')).toBe(true);
    expect(second.classes.has('instant')).toBe(true);
    expect(second.image.alt).toBe('Investigation desk view');
  });

  it('keeps object-to-object motion and hides a fading spare before any rapid replacement', () => {
    const { first, second, swap } = setup();
    swap.show(stillFrames('evidence', 'arthur'));
    second.image.onload?.();
    expect(first.classes.has('instant')).toBe(false);
    expect(second.classes.has('instant')).toBe(false);
    swap.show(stillFrames('witness', 'arthur'));
    expect(first.classes.has('instant')).toBe(true);
    expect(first.classes.has('visible')).toBe(false);
    expect(second.classes.has('visible')).toBe(true);
    first.image.onload?.();
    expect(first.classes.has('instant')).toBe(true);
    expect(second.classes.has('instant')).toBe(true);
  });

  it('cuts both layers under reduced motion or an explicit instant request even for desk views', () => {
    for (const reduced of [true, false]) {
      const { first, second, swap } = setup(reduced);
      swap.show(stillFrames('evidence', 'arthur'), !reduced);
      second.image.onload?.();
      expect(first.classes.has('instant')).toBe(true);
      expect(second.classes.has('instant')).toBe(true);
    }
  });

  it('cannot show a stale witness or follow an obsolete error callback', () => {
    const { first, second, swap } = setup();
    swap.show(stillFrames('witness', 'arthur'));
    const lateLoad = second.image.onload!;
    const lateError = second.image.onerror!;
    swap.show(stillFrames('witness', 'june'));
    lateLoad(); lateError();
    expect(second.classes.has('visible')).toBe(false);
    expect(second.requests).toEqual(['/fallback/witness-arthur-neutral.webp', '/fallback/witness-june-neutral.webp']);
    second.image.currentSrc = 'http://localhost/fallback/witness-arthur-neutral.webp';
    second.image.onload?.(); // old decoded pixels must not activate a new witness
    expect(second.classes.has('visible')).toBe(false);
    second.image.currentSrc = 'http://localhost/fallback/witness-june-neutral.webp';
    second.image.onload?.();
    expect(second.image.alt).toContain('June Bell');
    swap.show(stillFrames('witness', 'sato'));
    // A previous witness is hidden immediately rather than mislabeled as the new one.
    expect(second.classes.has('visible')).toBe(false);
    expect(second.attrs.get('aria-hidden')).toBe('true');
    first.image.onload?.();
    expect(first.image.alt).toContain('Mina Sato');
    expect(first.classes.has('visible')).toBe(true);
  });

  it('recognizes a visible witness when ownership transfers to another still controller', () => {
    const first = frame(true, '/fallback/witness-arthur-neutral.webp');
    const second = frame();
    const swap = createStillSwap([first.dom, second.dom], () => false);
    swap.show(stillFrames('witness', 'june'));
    expect(first.classes.has('visible')).toBe(false);
    expect(first.attrs.get('aria-hidden')).toBe('true');
    second.image.onload?.();
    expect(second.image.alt).toContain('June Bell');
  });

  it('retries the same exhausted witness view after reconnect without showing stale pixels', () => {
    const first = frame(true, '/fallback/witness-arthur-neutral.webp');
    const second = frame();
    const online = new EventTarget();
    const swap = createStillSwap([first.dom, second.dom], () => false, online);
    const frames = stillFrames('witness', 'june');
    swap.show(frames);
    const staleLoad = second.image.onload!;
    second.image.onerror?.(); second.image.onerror?.(); second.image.onerror?.();
    expect(second.requests).toEqual(frames.map(item => item.path));
    expect(first.classes.has('visible')).toBe(false);
    expect(second.classes.has('visible')).toBe(false);
    online.dispatchEvent(new Event('online'));
    expect(second.requests.at(-1)).toBe(frames[0].path);
    expect(second.requests).toHaveLength(4);
    staleLoad();
    expect(second.classes.has('visible')).toBe(false);
    online.dispatchEvent(new Event('online'));
    expect(second.requests).toHaveLength(4);
    second.image.onload?.();
    expect(second.image.alt).toContain('June Bell');
    expect(second.classes.has('visible')).toBe(true);
    expect(first.classes.has('visible')).toBe(false);
  });

  it('allows a manual same-route retry after exhaustion and cancels the old owner reconnect callback', () => {
    const first = frame(true, '/fallback/witness-arthur-neutral.webp');
    const second = frame();
    const online = new EventTarget();
    const swap = createStillSwap([first.dom, second.dom], () => false, online);
    const frames = stillFrames('witness', 'june');
    swap.show(frames);
    second.image.onerror?.(); second.image.onerror?.(); second.image.onerror?.();
    expect(second.requests).toHaveLength(3);
    swap.show(frames);
    expect(second.requests).toHaveLength(4);
    second.image.onerror?.(); second.image.onerror?.(); second.image.onerror?.();
    expect(second.requests).toHaveLength(6);
    swap.cancel();
    const nextOwner = createStillSwap([first.dom, second.dom], () => false, online);
    nextOwner.show(stillFrames('witness', 'sato'));
    const before = [...first.requests, ...second.requests];
    online.dispatchEvent(new Event('online'));
    expect([...first.requests, ...second.requests]).toEqual(before);
    nextOwner.cancel();
  });

  it('retries a preferred witness after a degraded successful fallback and keeps stale identities hidden', () => {
    const first = frame(true, '/fallback/witness-arthur-neutral.webp');
    const second = frame();
    const online = new EventTarget();
    const swap = createStillSwap([first.dom, second.dom], () => false, online);
    const frames = stillFrames('witness', 'sato');
    swap.show(frames);
    const obsoleteLoad = second.image.onload!;
    const obsoleteError = second.image.onerror!;
    second.image.onerror?.(); second.image.onerror?.();
    const fallbackLoad = second.image.onload!;
    const fallbackError = second.image.onerror!;
    fallbackLoad();
    expect(second.image.alt).toBe('Investigation desk view');
    expect(second.classes.has('visible')).toBe(true);
    expect(first.classes.has('visible')).toBe(false);
    // Repeated presentation updates must not reload an already displayed fallback.
    for (let i = 0; i < 50; i++) swap.show(frames);
    expect(second.requests).toEqual(frames.map(item => item.path));
    obsoleteLoad(); obsoleteError(); // earlier frames cannot replace the successful fallback
    expect(second.image.alt).toBe('Investigation desk view');
    online.dispatchEvent(new Event('online'));
    expect(first.requests).toEqual([frames[0].path]);
    expect(second.classes.has('visible')).toBe(true);
    online.dispatchEvent(new Event('online'));
    fallbackLoad(); fallbackError(); // old fallback callbacks cannot replace the reconnect attempt
    expect(first.requests).toHaveLength(1);
    first.image.currentSrc = 'http://localhost/fallback/witness-arthur-neutral.webp';
    first.image.onload?.();
    expect(first.classes.has('visible')).toBe(false);
    first.image.currentSrc = 'http://localhost/fallback/witness-sato-neutral.webp';
    first.image.onload?.();
    expect(first.classes.has('visible')).toBe(true);
    expect(first.image.alt).toContain('Mina Sato');
    expect(first.classes.has('instant')).toBe(true);
    expect(second.classes.has('instant')).toBe(true);
    expect(second.classes.has('visible')).toBe(false);
    online.dispatchEvent(new Event('online'));
    swap.show(frames);
    expect(first.requests).toHaveLength(1);
    expect(second.requests).toHaveLength(3);
  });

  it('retries when degraded fallback reuses the visible cached desk, with no duplicate fallback fetch', () => {
    const first = frame(true, '/fallback/establishing.webp');
    const second = frame();
    const online = new EventTarget();
    const swap = createStillSwap([first.dom, second.dom], () => false, online);
    const frames = stillFrames('witness', 'june');
    swap.show(frames);
    second.image.onerror?.(); second.image.onerror?.();
    expect(first.classes.has('visible')).toBe(true);
    expect(second.requests).toEqual(frames.slice(0, 2).map(item => item.path));
    online.dispatchEvent(new Event('online'));
    expect(second.requests).toEqual([frames[0].path, frames[1].path, frames[0].path]);
    second.image.onload?.();
    expect(second.image.alt).toContain('June Bell');
    expect(second.classes.has('visible')).toBe(true);
  });

  it('handles reconnect while a lower-priority frame is still in flight', () => {
    const first = frame(true, '/fallback/witness-arthur-neutral.webp');
    const second = frame();
    const online = new EventTarget();
    const swap = createStillSwap([first.dom, second.dom], () => false, online);
    const frames = stillFrames('witness', 'sato');
    swap.show(frames);
    second.image.onerror?.();
    const lateFallback = second.image.onload!;
    const lateError = second.image.onerror!;
    online.dispatchEvent(new Event('online'));
    expect(second.requests).toEqual([frames[0].path, frames[1].path, frames[0].path]);
    lateFallback(); lateError();
    expect(second.classes.has('visible')).toBe(false);
    second.image.onload?.();
    expect(second.image.alt).toContain('Mina Sato');
  });

  it('does not let disposed ownership or an obsolete degraded reconnect callback retry a new route', () => {
    const first = frame(true, '/fallback/establishing.webp');
    const second = frame();
    const online = new EventTarget();
    const listen = vi.spyOn(online, 'addEventListener');
    const owner = createStillSwap([first.dom, second.dom], () => false, online);
    owner.show(stillFrames('witness', 'june'));
    second.image.onerror?.(); second.image.onload?.();
    const obsolete = listen.mock.calls.find(([type]) => type === 'online')?.[1] as EventListener;
    const still = stillFrames('witness', 'sato');
    // A newer degraded generation must not be retried by the old recovery closure.
    owner.show(still);
    first.image.onerror?.(); first.image.onload?.();
    const current = [...first.requests, ...second.requests];
    obsolete(new Event('online'));
    expect([...first.requests, ...second.requests]).toEqual(current);
    owner.cancel();
    const next = createStillSwap([first.dom, second.dom], () => false, online);
    next.show(stillFrames('witness', 'arthur'));
    const transferred = [...first.requests, ...second.requests];
    online.dispatchEvent(new Event('online'));
    expect([...first.requests, ...second.requests]).toEqual(transferred);
    next.cancel();
    listen.mockRestore();
  });

  it('never arms a reconnect or follows a late error after the preferred frame succeeds', () => {
    const first = frame(true, '/fallback/establishing.webp');
    const second = frame();
    const online = new EventTarget();
    const listen = vi.spyOn(online, 'addEventListener');
    const swap = createStillSwap([first.dom, second.dom], () => false, online);
    const frames = stillFrames('witness', 'arthur');
    swap.show(frames);
    const lateError = second.image.onerror!;
    second.image.onload?.();
    lateError();
    for (let i = 0; i < 3; i++) online.dispatchEvent(new Event('online'));
    expect(second.requests).toEqual([frames[0].path]);
    expect(second.image.alt).toContain('Arthur Bell');
    expect(listen).not.toHaveBeenCalled();
    listen.mockRestore();
  });

  it('degrades through generic assets, never loops, and cancels late events on departure', () => {
    const { first, second, swap } = setup();
    swap.show(stillFrames('witness', 'sato'));
    second.image.onerror?.(); second.image.onerror?.();
    expect(second.requests).toEqual(['/fallback/witness-sato-neutral.webp', '/fallback/witness.webp']);
    expect(first.classes.has('visible')).toBe(true); // establishment asset already on screen; no duplicate request
    expect(first.image.alt).toBe('Investigation desk view');
    swap.show(stillFrames('witness', 'june'));
    second.image.onerror?.();
    second.image.onload?.();
    expect(second.image.alt).toContain('witness chair');
    expect(second.image.alt).not.toContain('June');
    swap.show(stillFrames('witness', 'arthur'));
    const pending = first.image.onload!;
    swap.cancel(); pending();
    expect(first.classes.has('visible')).toBe(false);
    expect(first.image.onload).toBeNull();
  });
});
