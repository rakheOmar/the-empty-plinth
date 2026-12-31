import { MinicoError } from '../minico-contract';
import type { TestimonyRequest } from '../testimony-policy';
import type { WorkerRequest, WorkerResponse } from './worker';

export type ModelStatus =
  | { phase: 'idle' }
  | { phase: 'loading'; percent: number }
  | { phase: 'ready'; saved: boolean }
  | { phase: 'error'; message: string };

export function createBrowserMinico(publish: (status: ModelStatus) => void) {
  let worker: Worker | undefined;
  let ready = false;
  let sequence = 0;
  let pending: { id: number; finish: (result: string | Error) => void } | undefined;
  let loadTimer: ReturnType<typeof setTimeout>;

  function stop(message?: string) {
    clearTimeout(loadTimer);
    worker?.terminate();
    worker = undefined;
    ready = false;
    pending?.finish(new MinicoError('aborted', message ?? 'Interview cancelled.'));
    publish(message ? { phase: 'error', message } : { phase: 'idle' });
  }

  function load() {
    if (worker) return;
    publish({ phase: 'loading', percent: 0 });
    try {
      const instance = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker = instance;
      const resetTimeout = () => {
        clearTimeout(loadTimer);
        loadTimer = setTimeout(() => stop('Loading stalled. Check your connection and retry.'), 180000);
      };
      resetTimeout();
      instance.onerror = () => {
        if (worker === instance) stop('Could not start the Minico worker. Reload the page and retry.');
      };
      instance.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        if (worker !== instance) return;
        switch (data.type) {
          case 'progress':
            resetTimeout();
            publish({ phase: 'loading', percent: data.percent });
            break;
          case 'ready':
            clearTimeout(loadTimer);
            ready = true;
            publish({ phase: 'ready', saved: data.saved });
            break;
          case 'failed':
            stop(data.message);
            break;
          case 'error':
          case 'result':
            if (pending?.id === data.id) {
              pending.finish(data.type === 'result' ? data.output : new MinicoError('model', data.message));
            }
        }
      };
      instance.postMessage({ type: 'load' } satisfies WorkerRequest);
    } catch {
      stop('Your browser blocked the Minico worker. Try desktop Chrome or Edge.');
    }
  }

  async function complete({ prompt, schema, sampling }: TestimonyRequest, signal?: AbortSignal) {
    if (signal?.aborted) throw new MinicoError('aborted', 'Interview cancelled.');
    const instance = worker;
    if (!ready || !instance) throw new MinicoError('model', 'Load Minico before interviewing a witness.');
    if (pending) throw new MinicoError('model', 'Another interview is in progress.');
    const id = ++sequence;
    return new Promise<string>((resolve, reject) => {
      function finish(result: string | Error) {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
        pending = undefined;
        if (typeof result === 'string') resolve(result);
        else reject(result);
      }
      const abort = () => {
        instance.postMessage({ type: 'cancel', id } satisfies WorkerRequest);
        finish(new MinicoError('aborted', 'Interview cancelled.'));
      };
      const timeout = setTimeout(() => stop('The GPU took too long. Reload Minico and try Still mode.'), 120000);
      pending = { id, finish };
      signal?.addEventListener('abort', abort, { once: true });
      instance.postMessage({ type: 'generate', id, prompt, schema, sampling } satisfies WorkerRequest);
    });
  }

  return { load, stop, complete };
}
