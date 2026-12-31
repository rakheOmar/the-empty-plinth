import { describe, expect, it, vi } from 'vitest';
import {
  prefetchStageAssets,
  selectStageAssets,
  type PrefetchProgress,
} from '@/lib/asset-prefetch';
import type { CastManifest } from '@/types/game';

function createManifest(overrides?: Partial<CastManifest>): CastManifest {
  return {
    characterAssets: [
      { path: 'runtime/witness-arthur.glb', character: 'arthur', tier: 'desktop' },
      { path: 'runtime/witness-june.glb', character: 'june', tier: 'desktop' },
      { path: 'runtime/witness-sato.glb', character: 'sato', tier: 'desktop' },
      { path: 'runtime/character-clerk.glb', character: 'clerk', tier: 'desktop' },
      { path: 'runtime/witness-arthur-mobile.glb', character: 'arthur', tier: 'mobile' },
      { path: 'runtime/witness-june-mobile.glb', character: 'june', tier: 'mobile' },
      { path: 'runtime/witness-sato-mobile.glb', character: 'sato', tier: 'mobile' },
    ],
    separateProp: { path: 'runtime/arthur-mug-anchor.glb' },
    ...overrides,
  };
}

describe('selectStageAssets', () => {
  it('selects desktop desk, primary witnesses, and separateProp without mobile or secondary cast', () => {
    const assets = selectStageAssets(createManifest(), false);

    expect(assets.map((asset) => asset.url)).toEqual([
      '/assets/desk-desktop.glb',
      '/cast/witness-arthur.glb',
      '/cast/witness-june.glb',
      '/cast/witness-sato.glb',
      '/cast/arthur-mug-anchor.glb',
    ]);
    expect(assets.map((asset) => asset.label)).toEqual([
      'Investigation desk',
      'Arthur Bell model',
      'June Bell model',
      'Mina Sato model',
      'Desk prop',
    ]);
    expect(assets.some((asset) => asset.url.includes('mobile'))).toBe(false);
    expect(assets.some((asset) => asset.url.includes('clerk'))).toBe(false);
  });

  it('selects mobile tier assets without desktop duplicates', () => {
    const assets = selectStageAssets(createManifest(), true);

    expect(assets.map((asset) => asset.url)).toEqual([
      '/assets/desk-mobile.glb',
      '/cast/witness-arthur-mobile.glb',
      '/cast/witness-june-mobile.glb',
      '/cast/witness-sato-mobile.glb',
      '/cast/arthur-mug-anchor.glb',
    ]);
    expect(assets.some((asset) => asset.url.includes('desk-desktop'))).toBe(false);
    expect(assets.some((asset) => asset.url === '/cast/witness-arthur.glb')).toBe(false);
  });

  it('falls back to desktop entry when a mobile witness entry is missing', () => {
    const manifest = createManifest({
      characterAssets: [
        { path: 'runtime/witness-arthur.glb', character: 'arthur', tier: 'desktop' },
        { path: 'runtime/witness-arthur-mobile.glb', character: 'arthur', tier: 'mobile' },
        { path: 'runtime/witness-june.glb', character: 'june', tier: 'desktop' },
        { path: 'runtime/witness-sato.glb', character: 'sato', tier: 'desktop' },
      ],
    });

    const assets = selectStageAssets(manifest, true);
    expect(assets.map((asset) => asset.url)).toEqual([
      '/assets/desk-mobile.glb',
      '/cast/witness-arthur-mobile.glb',
      '/cast/witness-june.glb',
      '/cast/witness-sato.glb',
      '/cast/arthur-mug-anchor.glb',
    ]);
  });

  it('deduplicates assets by URL and omits separateProp when absent', () => {
    const manifest = createManifest({
      characterAssets: [
        { path: 'runtime/witness-arthur.glb', character: 'arthur', tier: 'desktop' },
        { path: 'runtime/witness-arthur.glb', character: 'arthur', tier: 'desktop' },
        { path: 'runtime/witness-june.glb', character: 'june', tier: 'desktop' },
        { path: 'runtime/witness-sato.glb', character: 'sato', tier: 'desktop' },
      ],
      separateProp: undefined,
    });

    const assets = selectStageAssets(manifest, false);
    const urls = assets.map((asset) => asset.url);
    expect(urls).toHaveLength(4);
    expect(new Set(urls).size).toBe(4);
  });
});

describe('prefetchStageAssets', () => {
  it('downloads selected tier with force-cache and reports incremental progress to ready', async () => {
    const manifest = createManifest();
    const events: PrefetchProgress[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/cast/manifest.json') {
        return new Response(JSON.stringify(manifest), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      expect(init?.cache).toBe('force-cache');
      const chunk1 = new Uint8Array(4);
      const chunk2 = new Uint8Array(4);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(chunk1);
          controller.enqueue(chunk2);
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Length': '8' },
      });
    });

    const controller = new AbortController();
    const result = await prefetchStageAssets(
      (progress) => events.push(progress),
      controller.signal,
      { lowPower: false, fetchImpl: fetchMock, concurrency: 2 },
    );

    expect(result).toEqual({
      status: 'ready',
      percent: 100,
      loadedFiles: 5,
      totalFiles: 5,
      currentLabel: '3D stage ready',
    });
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(events.some((event) => event.status === 'loading' && event.percent > 0 && event.percent < 100)).toBe(true);
    expect(events.at(-1)).toEqual(result);
  });

  it('returns skipped without throwing when aborted', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      controller.abort();
      if (init?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      return new Response(JSON.stringify(createManifest()), { status: 200 });
    });

    const events: PrefetchProgress[] = [];
    const result = await prefetchStageAssets(
      (progress) => events.push(progress),
      controller.signal,
      { lowPower: true, fetchImpl: fetchMock },
    );

    expect(result).toEqual({
      status: 'skipped',
      percent: 0,
      loadedFiles: 0,
      totalFiles: 0,
      currentLabel: 'Prefetch cancelled',
    });
    expect(events.at(-1)).toEqual(result);
  });

  it('returns error without throwing on HTTP failure', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === '/cast/manifest.json') {
        return new Response(JSON.stringify(createManifest()), { status: 200 });
      }
      if (url === '/assets/desk-desktop.glb') {
        return new Response('missing', { status: 404 });
      }
      return new Response(new Uint8Array(2), { status: 200 });
    });

    const events: PrefetchProgress[] = [];
    const result = await prefetchStageAssets(
      (progress) => events.push(progress),
      controller.signal,
      { lowPower: false, fetchImpl: fetchMock, concurrency: 1 },
    );

    expect(result.status).toBe('error');
    expect(result.currentLabel).toBe('3D prefetch incomplete');
    expect(result.error).toContain('404');
    expect(result.loadedFiles).toBe(0);
    expect(result.totalFiles).toBe(5);
    expect(events.at(-1)).toEqual(result);
  });
});
