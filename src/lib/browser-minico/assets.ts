import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

const revision = '735ea00f0fac3e31afdf7e91eed6a09f03b7867e';
const base = `https://huggingface.co/Mincofficial/Minico-M2.1-1.7B-ONNX/resolve/${revision}/`;
export const modelCache = 'plinth-minico-' + revision;
const files = {
  config: ['tokenizer_config.json', 1545, 'bf028f813efc6137bc07ed045cafe71820df9a5e26a38e39954706ed1e30a457'],
  tokenizer: ['tokenizer.json', 17908635, '7e226e34bface23ccf6e495d157bf77186c1c30a7659880e1a8994db528c3701'],
  graph: ['onnx/model_q4f16.onnx', 268082, '662d68d4ecb6e92d0da318fe6cc603f1c8be6175a32195c4c8aa01bc9f5e5f2b'],
  weights: ['onnx/model_q4f16.onnx_data', 1382930432, '037a0a8ae1d31bbbd087959a50310c088166aba71d20b3da89727394efbfd4f1'],
} as const;

const blockSize = 32 * 1024 * 1024;
export async function loadAsset(
  cache: Cache, url: string, size: number, expected: string, progress: (bytes: number) => void,
) {
  // Save complete blocks as we go. A cancelled load resumes at the first missing block.
  const data = new Uint8Array(size);
  const hash = sha256.create();
  const key = (offset: number) => url + '?block=' + offset;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let offset = 0;
  let saved = true;
  try {
    for (let start = 0; start < size; start += blockSize) {
      const end = Math.min(size, start + blockSize);
      const hit = !reader && await cache.match(key(start));
      if (hit) {
        const bytes = new Uint8Array(await hit.arrayBuffer());
        if (bytes.length === end - start) {
          data.set(bytes, start);
          offset = end;
        }
      }
      if (offset < end && !reader) {
        const response = await fetch(url, {
          headers: start ? { Range: `bytes=${start}-` } : {},
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        });
        if (!response.ok || !response.body) throw Error('Download failed. Check your connection and retry.');
        reader = response.body.getReader();
        if (response.status === 200) offset = 0; // Host ignored Range.
      }
      let lastEmit = 0;
      let lastBytes = offset;
      while (offset < end && reader) {
        const { done, value } = await reader.read();
        if (done || offset + value.length > size) throw Error('Incomplete model file. Retry the download.');
        data.set(value, offset);
        offset += value.length;
        const now = Date.now();
        if (offset === end || now - lastEmit >= 200 || offset - lastBytes >= 512 * 1024) {
          progress(offset);
          lastEmit = now;
          lastBytes = offset;
        }
      }
      const block = data.subarray(start, end);
      hash.update(block);
      if (reader && saved) {
        try { await cache.put(key(start), new Response(block)); }
        catch { saved = false; } // Low storage: keep playing with the in-memory copy.
      }
      progress(end);
    }
    if (bytesToHex(hash.digest()) !== expected) {
      for (let i = 0; i < size; i += blockSize) await cache.delete(key(i));
      throw Error('Minico file verification failed. Retry the download.');
    }
    return { data, saved };
  } finally {
    await reader?.cancel().catch(() => {});
  }
}

export async function loadModel(progress: (percent: number) => void) {
  const cache = await caches.open(modelCache);
  const total = Object.values(files).reduce((sum, [, size]) => sum + size, 0);
  let loaded = 0;
  let peakPercent = 0;
  let saved = true;
  async function read([name, size, digest]: typeof files[keyof typeof files]) {
    const asset = await loadAsset(cache, base + name, size, digest,
      bytes => {
        const next = Math.min(100, Math.floor((loaded + bytes) * 100 / total));
        if (next > peakPercent) {
          peakPercent = next;
          progress(peakPercent);
        }
      });
    loaded += size;
    saved &&= asset.saved;
    return asset.data;
  }
  const json = (data: Uint8Array) => JSON.parse(new TextDecoder().decode(data));
  const config = json(await read(files.config));
  const tokenizer = json(await read(files.tokenizer));
  const graph = await read(files.graph);
  const weights = await read(files.weights);
  return { config, tokenizer, graph, weights, saved };
}
