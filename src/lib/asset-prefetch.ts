import { assetURL } from '@/lib/stage-assets';
import type { CastManifest, WitnessId } from '@/types/game';

export type PrefetchStatus = 'idle' | 'loading' | 'ready' | 'skipped' | 'error';

export interface PrefetchAsset {
  url: string;
  label: string;
  bytes?: number;
}

export interface PrefetchProgress {
  status: PrefetchStatus;
  percent: number;
  loadedFiles: number;
  totalFiles: number;
  currentLabel: string;
  error?: string;
}

const PRIMARY_WITNESSES: ReadonlyArray<{ id: WitnessId; label: string }> = [
  { id: 'arthur', label: 'Arthur Bell model' },
  { id: 'june', label: 'June Bell model' },
  { id: 'sato', label: 'Mina Sato model' },
];

const DEFAULT_CONCURRENCY = 2;

function readOptionalBytes(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function parseContentLength(headers: Headers | undefined): number | null {
  if (!headers || typeof headers.get !== 'function') return null;
  for (const name of ['content-length', 'x-file-size']) {
    const raw = headers.get(name);
    if (!raw) continue;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error);
}

export function isLowPowerDevice(): boolean {
  const isNarrowViewport =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 767px)').matches;

  if (isNarrowViewport) return true;

  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { deviceMemory?: number };
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) {
      return true;
    }
  }

  return false;
}

export function selectStageAssets(manifest: CastManifest, lowPower: boolean): PrefetchAsset[] {
  const desiredTier: 'mobile' | 'desktop' = lowPower ? 'mobile' : 'desktop';
  const assets: PrefetchAsset[] = [];
  const seenUrls = new Set<string>();

  const pushUnique = (url: string, label: string, bytes?: number): void => {
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    assets.push(bytes !== undefined ? { url, label, bytes } : { url, label });
  };

  pushUnique(
    lowPower ? '/assets/desk-mobile.glb' : '/assets/desk-desktop.glb',
    'Investigation desk',
  );

  for (const witness of PRIMARY_WITNESSES) {
    const match =
      manifest.characterAssets.find(
        (entry) => entry.character === witness.id && entry.tier === desiredTier,
      ) ??
      (desiredTier === 'mobile'
        ? manifest.characterAssets.find(
            (entry) => entry.character === witness.id && entry.tier === 'desktop',
          )
        : undefined);

    if (match) {
      const bytes = readOptionalBytes((match as { bytes?: unknown }).bytes);
      pushUnique(assetURL(match.path), witness.label, bytes);
    }
  }

  if (manifest.separateProp) {
    const bytes = readOptionalBytes((manifest.separateProp as { bytes?: unknown }).bytes);
    pushUnique(assetURL(manifest.separateProp.path), 'Desk prop', bytes);
  }

  return assets;
}

async function consumeResponse(
  response: Response,
  signal: AbortSignal,
  onFraction: (fraction: number) => void,
): Promise<void> {
  const totalBytes = parseContentLength(response.headers);
  const body = response.body;

  if (totalBytes !== null && body && typeof body.getReader === 'function') {
    const reader = body.getReader();
    let received = 0;
    try {
      while (true) {
        if (signal.aborted) {
          await reader.cancel().catch(() => {});
          return;
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.byteLength;
          onFraction(Math.min(1, received / totalBytes));
        }
      }
      onFraction(1);
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    }
    return;
  }

  await response.arrayBuffer();
  onFraction(1);
}

export async function prefetchStageAssets(
  onProgress: (progress: PrefetchProgress) => void,
  signal: AbortSignal,
  options?: { lowPower?: boolean; fetchImpl?: typeof fetch; concurrency?: number },
): Promise<PrefetchProgress> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const concurrency = Math.max(1, Math.floor(options?.concurrency ?? DEFAULT_CONCURRENCY));

  const finishSkipped = (loadedFiles: number, totalFiles: number): PrefetchProgress => {
    const progress: PrefetchProgress = {
      status: 'skipped',
      percent: 0,
      loadedFiles,
      totalFiles,
      currentLabel: 'Prefetch cancelled',
    };
    onProgress(progress);
    return progress;
  };

  if (signal.aborted) {
    return finishSkipped(0, 0);
  }

  let loadedFiles = 0;
  let totalFiles = 0;
  let currentPercent = 0;

  try {
    const initial: PrefetchProgress = {
      status: 'loading',
      percent: 0,
      loadedFiles: 0,
      totalFiles: 0,
      currentLabel: 'Loading stage manifest',
    };
    onProgress(initial);

    const manifestResponse = await fetchFn('/cast/manifest.json', { signal });
    if (signal.aborted) {
      return finishSkipped(0, 0);
    }
    if (!manifestResponse.ok) {
      throw new Error(`Manifest request failed (${manifestResponse.status})`);
    }

    const manifest = (await manifestResponse.json()) as CastManifest;
    if (signal.aborted) {
      return finishSkipped(0, 0);
    }

    const assets = selectStageAssets(manifest, options?.lowPower ?? isLowPowerDevice());
    totalFiles = assets.length;

    if (totalFiles === 0) {
      const ready: PrefetchProgress = {
        status: 'ready',
        percent: 100,
        loadedFiles: 0,
        totalFiles: 0,
        currentLabel: '3D stage ready',
      };
      onProgress(ready);
      return ready;
    }

    const fileFractions = new Array<number>(totalFiles).fill(0);
    let nextIndex = 0;
    let firstError: unknown = null;

    const computePercent = (): number => {
      const sum = fileFractions.reduce((acc, value) => acc + value, 0);
      currentPercent = clampPercent((sum / totalFiles) * 100);
      return currentPercent;
    };

    const emitLoading = (label: string): void => {
      onProgress({
        status: 'loading',
        percent: computePercent(),
        loadedFiles,
        totalFiles,
        currentLabel: label,
      });
    };

    const worker = async (): Promise<void> => {
      while (true) {
        if (signal.aborted || firstError !== null) return;
        const index = nextIndex;
        nextIndex += 1;
        if (index >= totalFiles) return;

        const asset = assets[index];
        emitLoading(asset.label);

        try {
          const response = await fetchFn(asset.url, {
            cache: 'force-cache',
            signal,
          });
          if (signal.aborted) return;
          if (!response.ok) {
            throw new Error(`Failed to prefetch ${asset.label} (${response.status})`);
          }

          await consumeResponse(response, signal, (fraction) => {
            if (signal.aborted || firstError !== null) return;
            fileFractions[index] = fraction;
            if (fraction < 1) {
              emitLoading(asset.label);
            }
          });
          if (signal.aborted) return;

          fileFractions[index] = 1;
          loadedFiles += 1;
          emitLoading(asset.label);
        } catch (error) {
          if (signal.aborted) return;
          if (firstError === null) firstError = error;
          return;
        }
      }
    };

    const workerCount = Math.min(concurrency, totalFiles);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    if (signal.aborted) {
      return finishSkipped(loadedFiles, totalFiles);
    }
    if (firstError !== null) {
      throw firstError;
    }

    const ready: PrefetchProgress = {
      status: 'ready',
      percent: 100,
      loadedFiles,
      totalFiles,
      currentLabel: '3D stage ready',
    };
    onProgress(ready);
    return ready;
  } catch (error) {
    if (signal.aborted) {
      return finishSkipped(loadedFiles, totalFiles);
    }

    const failed: PrefetchProgress = {
      status: 'error',
      percent: currentPercent,
      loadedFiles,
      totalFiles,
      currentLabel: '3D prefetch incomplete',
      error: errorMessage(error),
    };
    onProgress(failed);
    return failed;
  }
}
