/// <reference types="@webgpu/types" />
import { Tokenizer } from '@huggingface/tokenizers';
import * as ort from 'onnxruntime-web/jspi';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.jspi.wasm?url';
import { loadModel } from './assets';

export async function createRuntime(progress: (percent: number) => void, lost: () => void) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter?.features.has('shader-f16') || !('Suspending' in WebAssembly) ||
    adapter.limits.maxStorageBufferBindingSize < 262144000 || adapter.limits.maxBufferSize < 262144000) {
    throw Error('Minico needs WebGPU with float16 and a recent browser. Try updated desktop Chrome or Edge with hardware acceleration.');
  }
  if (!self.caches) throw Error('Allow site storage to load Minico.');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href };
  const { graph, weights, config, tokenizer, saved } = await loadModel(progress);
  const codec = new Tokenizer(tokenizer, config);
  const session = await ort.InferenceSession.create(graph, {
    executionProviders: ['webgpu'],
    externalData: [{ path: 'model_q4f16.onnx_data', data: weights }],
    preferredOutputLocation: { logits: 'cpu', ...Object.fromEntries(
      Array.from({ length: 24 }, (_, i) => [
        ['present_conv.' + i, 'gpu-buffer'],
        ['present.' + i + '.key', 'gpu-buffer'],
        ['present.' + i + '.value', 'gpu-buffer'],
      ]).flat(),
    ) },
  });
  const device = await ort.env.webgpu.device;
  void device.lost.then(lost);
  return { session, codec, saved };
}

export type Runtime = Awaited<ReturnType<typeof createRuntime>>;

function int64(data: number[], dims = [1, data.length]) {
  return new ort.Tensor('int64', BigInt64Array.from(data, BigInt), dims);
}

// LFM3 mixes short convolutions with attention. Keep both kinds of state on
// the GPU between decode steps, and start a fresh cache for each interview.
export function createDecoder({ session }: Runtime, cancelled: () => boolean) {
  const state: Record<string, ort.Tensor> = {};
  for (const name of session.inputNames) {
    if (name.startsWith('past_conv.')) {
      state[name] = new ort.Tensor('float16', new Uint16Array(2048 * 7), [1, 2048, 7]);
    } else if (name.startsWith('past_key_values.')) {
      state[name] = new ort.Tensor('float16', new Uint16Array(0), [1, 4, 0, 128]);
    }
  }
  let length = 0;
  const dispose = () => Object.values(state).forEach(tensor => tensor.dispose());
  async function step(ids: number[]) {
    if (cancelled()) throw Error('Interview cancelled.');
    if (!ids.length || length + ids.length > 8192) throw Error('This interview exceeds the local context limit. Shorten the question or remove an exhibit.');
    const output = await session.run({
      ...state,
      input_ids: int64(ids),
      attention_mask: int64(Array(length + ids.length).fill(1)),
      position_ids: int64(ids.map((_, i) => length + i)),
      logits_to_keep: int64([1], [1]),
    });
    length += ids.length;
    dispose();
    for (const name of Object.keys(state)) {
      const next = name.replace('past_key_values.', 'present.').replace('past_conv.', 'present_conv.');
      state[name] = output[next];
    }
    const logits = new Float32Array(output.logits.data as Float32Array);
    output.logits.dispose();
    return logits;
  }
  return { step, dispose };
}
