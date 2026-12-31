import { createDecoder, createRuntime, type Runtime } from './runtime';
import type { TestimonySchema } from '../testimony-policy';
import { decodeTestimony } from './decode';
import type { MinicoSampling } from '../minico-contract';

export type WorkerRequest =
  | { type: 'load' }
  | { type: 'cancel'; id: number }
  | { type: 'generate'; id: number; prompt: string; schema: TestimonySchema; sampling: MinicoSampling };

export type WorkerResponse =
  | { type: 'progress'; percent: number }
  | { type: 'ready'; saved: boolean }
  | { type: 'failed'; message: string }
  | { type: 'result'; id: number; output: string }
  | { type: 'error'; id: number; message: string };

const emit = (message: WorkerResponse) => self.postMessage(message);
let runtime: Runtime;
let cancelledThrough = 0;
let queue = Promise.resolve();

async function load() {
  runtime = await createRuntime(
    percent => emit({ type: 'progress', percent }),
    () => emit({ type: 'failed', message: 'GPU disconnected. Close other graphics apps and reload Minico.' }),
  );
  const decoder = createDecoder(runtime, () => false);
  try {
    const scores = await decoder.step(runtime.codec.encode('Hello').ids);
    if (scores.length !== 128000 || !scores.every(Number.isFinite)) throw Error('Minico GPU check failed.');
  } finally {
    decoder.dispose();
  }
  emit({ type: 'ready', saved: runtime.saved });
}

async function generate(request: Extract<WorkerRequest, { type: 'generate' }>) {
  const { id, prompt, schema, sampling } = request;
  const cancelled = () => id <= cancelledThrough;
  if (cancelled()) return;
  const decoder = createDecoder(runtime, cancelled);
  try {
    const output = await decodeTestimony(runtime.codec, decoder.step, prompt, schema, sampling);
    if (!cancelled()) emit({ type: 'result', id, output });
  } catch (error) {
    if (!cancelled()) emit({ type: 'error', id, message: error instanceof Error ? error.message : 'Minico could not answer.' });
  } finally {
    decoder.dispose();
  }
}

self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type === 'cancel') {
    cancelledThrough = Math.max(cancelledThrough, data.id);
    return;
  }
  queue = queue.then(() => data.type === 'load' ? load() : generate(data)).catch(error => {
    console.error('Minico initialization failed', error);
    emit({ type: 'failed', message: error instanceof Error ? error.message : 'Cannot start Minico on this device.' });
  });
};
