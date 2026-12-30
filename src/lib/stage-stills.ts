import type { AnchorId, CastId, WitnessId } from '@/types/game';
import { isAnchorId } from '@/lib/stage-assets';
import { WITNESS_NAME } from '@/lib/constants';

export interface StillFrame {
  path: string;
  alt: string;
  witness: WitnessId | null;
}

function isWitness(id: CastId | null | undefined): id is WitnessId {
  return id === 'arthur' || id === 'june' || id === 'sato';
}

export function stillFrames(anchor: AnchorId, character: CastId | null | undefined): StillFrame[] {
  const id = isAnchorId(anchor) ? anchor : 'establishing';
  const generic: StillFrame = {
    path: `/fallback/${id}.webp`,
    alt: id === 'witness' ? 'Archive still of the investigation desk and witness chair' : 'Investigation desk view',
    witness: null,
  };
  const frames: StillFrame[] = [];
  if (id === 'witness' && isWitness(character)) {
    frames.push({
      path: `/fallback/witness-${character}-neutral.webp`,
      alt: `Archive still of ${WITNESS_NAME[character]} seated across the investigation desk`,
      witness: character,
    });
  }
  frames.push(generic);
  if (id !== 'establishing') {
    frames.push({ path: '/fallback/establishing.webp', alt: 'Investigation desk view', witness: null });
  }
  return frames;
}

export interface StillSwap {
  show(frames: readonly StillFrame[], instant?: boolean): void;
  cancel(): void;
}

/** Two-image swap with monotonically increasing requests; outdated load/error callbacks cannot win. */
export function createStillSwap(
  images: HTMLImageElement[],
  reducedMotion: () => boolean,
  onlineTarget: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | undefined = typeof window === 'undefined' ? undefined : window,
): StillSwap {
  let imageIndex = images.findIndex(image => image.classList.contains('visible'));
  if (imageIndex < 0) imageIndex = 0;
  let request = 0;
  let wanted = '';
  let retry: { kind: 'exhausted' | 'degraded'; frames: readonly StillFrame[]; instant: boolean } | null = null;
  let onlineListener: (() => void) | null = null;
  const initialSrc = images[imageIndex]?.getAttribute('src') ?? '';
  let visibleWitness = (/^\/fallback\/witness-(arthur|june|sato)-neutral\.webp$/.exec(initialSrc)?.[1] as WitnessId | undefined) ?? null;

  const clearRetry = () => {
    if (onlineListener) onlineTarget?.removeEventListener('online', onlineListener);
    onlineListener = null;
    retry = null;
  };

  const cancel = () => {
    request++;
    wanted = '';
    clearRetry();
    for (const image of images) {
      image.onload = null;
      image.onerror = null;
    }
  };

  const show = (frames: readonly StillFrame[], instant = false) => {
    if (images.length < 2 || !frames.length) return;
    const key = frames.map(frame => frame.path).join('|');
    if (key === wanted && (retry?.kind !== 'exhausted' || typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    cancel();
    wanted = key;
    const generation = request;
    const oldImage = images[imageIndex];
    const targetIndex = 1 - imageIndex;
    const target = images[targetIndex];
    target.classList.add('instant');
    target.classList.remove('visible');
    if (visibleWitness && visibleWitness !== frames[0].witness) {
      // A previous witness must never be presented under a newly selected witness's name.
      oldImage.classList.add('instant');
      oldImage.classList.remove('visible');
      oldImage.setAttribute('aria-hidden', 'true');
      visibleWitness = null;
    }

    const recoverWhenOnline = (kind: 'exhausted' | 'degraded') => {
      if (generation !== request) return;
      if (retry && onlineListener) {
        retry.kind = kind;
        return;
      }
      retry = { kind, frames: [...frames], instant };
      const recover = () => {
        if (generation !== request || onlineListener !== recover || !retry) return;
        const failed = retry;
        wanted = '';
        show(failed.frames, failed.instant);
      };
      onlineListener = recover;
      onlineTarget?.addEventListener('online', recover, { once: true });
    };

    const load = (index: number) => {
      if (generation !== request) return;
      if (index >= frames.length) {
        target.onload = null;
        target.onerror = null;
        recoverWhenOnline('exhausted');
        return;
      }
      const frame = frames[index];
      if (oldImage.getAttribute('src') === frame.path && oldImage.classList.contains('visible')) {
        target.onload = null;
        target.onerror = null;
        oldImage.alt = frame.alt;
        oldImage.removeAttribute('aria-hidden');
        visibleWitness = frame.witness;
        if (index > 0) recoverWhenOnline('degraded');
        return;
      }
      let settled = false;
      const active = () => !settled && generation === request && target.getAttribute('src') === frame.path;
      const activate = () => {
        if (!active() || (target.currentSrc && new URL(target.currentSrc).pathname !== frame.path)) return;
        settled = true;
        target.onload = null;
        target.onerror = null;
        target.alt = frame.alt;
        target.removeAttribute('aria-hidden');
        oldImage.setAttribute('aria-hidden', 'true');
        const cut = instant || reducedMotion() || visibleWitness !== frame.witness || !oldImage.classList.contains('visible');
        target.classList.toggle('instant', cut);
        oldImage.classList.toggle('instant', cut);
        target.classList.add('visible');
        oldImage.classList.remove('visible');
        imageIndex = targetIndex;
        visibleWitness = frame.witness;
        if (index > 0) recoverWhenOnline('degraded');
      };
      target.alt = '';
      target.setAttribute('aria-hidden', 'true');
      target.onload = activate;
      target.onerror = () => {
        if (active()) {
          settled = true;
          // Reconnect may precede the completion of the lower-priority frame.
          if (index === 0) recoverWhenOnline('degraded');
          load(index + 1);
        }
      };
      target.src = frame.path;
      if (target.complete && target.naturalWidth) activate();
    };
    load(0);
  };

  return { show, cancel };
}
