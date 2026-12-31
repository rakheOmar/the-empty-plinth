import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { startLocalGameServer, prepareGlbSidecars } from './serve.mjs';

let root, upstream, server, calls, held, release;
let healthCode = 200;
const glb = Buffer.from('GLB structure fixture '.repeat(300));
const script = 'export const clue = "record";\n'.repeat(300);
const raw = (path, encoding, method = 'GET') => new Promise((resolve, reject) => {
  const req = request(new URL(path, server.url), { method, headers: encoding === undefined ? {} : { 'Accept-Encoding': encoding } }, res => {
    const chunks = []; res.on('data', chunk => chunks.push(chunk)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
  });
  req.on('error', reject); req.end();
});
const body = { prompt: 'test', json_schema: { type: 'object' }, stop: ['<|im_end|>'], n_predict: 160, temperature: 0.55, cache_prompt: true, top_p: 0.9, min_p: 0.05, repeat_penalty: 1.08, presence_penalty: 0.1, frequency_penalty: 0.05 };
const req = (path, init) => fetch(new URL(path, server.url), init);
const ask = (value = body) => req('/minico/completion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'plinth-local-proxy-'));
  mkdirSync(join(root, 'assets')); mkdirSync(join(root, 'audio')); mkdirSync(join(root, 'cast'));
  writeFileSync(join(root, 'index.html'), '<p>game</p><script type="module" src="/assets/index-test.js"></script>');
  writeFileSync(join(root, 'assets', 'index-test.js'), script);
  writeFileSync(join(root, 'audio', 'test.mp3'), Buffer.from([1,2]));
  writeFileSync(join(root, 'cast', 'test.glb'), Buffer.from([3,4]));
  writeFileSync(join(root, 'cast', 'large.glb'), glb);
  prepareGlbSidecars(root);
  writeFileSync(join(root, 'secret.txt'), 'not a built asset');
  writeFileSync(join(root, 'assets', 'engine.wasm'), Buffer.from([0,97,115,109]));
  calls = [];
  upstream = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/health') return Response.json({ status: healthCode === 200 ? 'ok' : 'offline' }, { status: healthCode });
    if (path === '/completion') {
      const value = await request.json(); calls.push(value);
      if (value.prompt === 'redirect') return Response.redirect('http://127.0.0.1:1/unwanted');
      if (value.prompt === 'timeout') await Bun.sleep(2200);
      if (value.prompt === 'held') await new Promise(resolve => { release = resolve; held = true; });
      return Response.json({ content: 'test reply' });
    }
    return Response.json({ error: 'not found' }, { status: 404 });
  }});
  server = startLocalGameServer({ dist: root, port: 0, minicoPort: upstream.port, healthTimeout: 1000, completionTimeout: 2000 });
});
afterAll(() => { server?.stop(true); upstream?.stop(true); rmSync(root, { recursive: true, force: true }); });

describe('loopback production game server', () => {
  test('rejects an unbuilt source tree', () => {
    const source = mkdtempSync(join(tmpdir(), 'plinth-source-'));
    try { writeFileSync(join(source, 'index.html'), '<script type="module" src="/src/main.tsx"></script>'); expect(() => startLocalGameServer({dist:source,port:0})).toThrow('built production app'); } finally { rmSync(source,{recursive:true,force:true}); }
  });
  test('serves only built files with correct MIME and head response', async () => {
    expect(await (await req('/')).text()).toContain('<p>game</p>');
    expect((await req('/secret.txt')).status).toBe(404);
    expect((await req('/audio/test.mp3')).headers.get('content-type')).toBe('audio/mpeg');
    expect((await req('/cast/test.glb')).headers.get('content-type')).toBe('model/gltf-binary');
    const wasm = await req('/assets/engine.wasm');
    expect(wasm.headers.get('content-type')).toContain('application/wasm');
    expect([...new Uint8Array(await wasm.arrayBuffer())]).toEqual([0,97,115,109]);
    const head = await req('/assets/engine.wasm', { method: 'HEAD' });
    expect(head.headers.get('content-length')).toBe('4'); expect(await head.text()).toBe('');
    expect((await req('/../README.md')).status).toBe(404);
    expect((await req('/tools/minico')).status).toBe(404);
    expect((await req('/minico/slots')).status).toBe(404);
    expect((await req('/', { method:'POST'})).status).toBe(405);
  });
  test('negotiates precompressed static representations without changing decoded bytes', async () => {
    const path = '/assets/index-test.js';
    const identity = await raw(path, undefined);
    expect(identity.body.toString()).toBe(script);
    expect(identity.headers['content-encoding']).toBeUndefined();
    expect(identity.headers.vary).toBe('Accept-Encoding');
    for (const encoding of ['br', 'gzip']) {
      const response = await raw(path, encoding);
      expect(response.status).toBe(200);
      expect(response.headers['content-encoding']).toBe(encoding);
      expect(response.headers['content-type']).toBe(identity.headers['content-type']);
      expect(Number(response.headers['content-length'])).toBe(response.body.length);
      expect(response.body.length).toBeLessThan(identity.body.length);
      expect((encoding === 'br' ? brotliDecompressSync : gunzipSync)(response.body).toString()).toBe(script);
      const head = await raw(path, encoding, 'HEAD');
      expect(head.headers['content-encoding']).toBe(encoding);
      expect(head.headers['content-length']).toBe(response.headers['content-length']);
      expect(head.body.length).toBe(0);
    }
    for (const [accept, selected] of [['gzip, BR', 'br'], ['br;q=0, gzip;q=0.5', 'gzip'], ['gzip;q=1, br;q=0.1', 'gzip'], ['gzip;q=0.2, identity;q=0.8', undefined], ['xgzip', undefined], ['gzip;q=0, *;q=0.8', 'br'], ['*;q=0, gzip;q=1', 'gzip'], ['br;q=invalid', undefined]]) {
      expect((await raw(path, accept)).headers['content-encoding']).toBe(selected);
    }
    expect((await raw(path, '*;q=0')).status).toBe(406);
    expect((await raw(path, 'identity;q=0')).status).toBe(406);
    const audio = await raw('/audio/test.mp3', 'gzip, br');
    expect(audio.headers['content-encoding']).toBeUndefined();
    expect([...audio.body]).toEqual([1,2]);
    expect((await raw('/minico/health', 'gzip, br')).headers['content-encoding']).toBeUndefined();
  });
  test('serves verified GLB sidecars only through original paths, preserving original size and identity fallback', async () => {
    const compressed = await raw('/cast/large.glb', 'br');
    expect(compressed.status).toBe(200);
    expect(compressed.headers['content-type']).toBe('model/gltf-binary');
    expect(compressed.headers['content-encoding']).toBe('br');
    expect(Number(compressed.headers['content-length'])).toBe(compressed.body.length);
    expect(compressed.headers['x-file-size']).toBe(String(glb.length));
    expect(brotliDecompressSync(compressed.body)).toEqual(glb);
    const head = await raw('/cast/large.glb', 'br', 'HEAD');
    expect(head.headers['content-length']).toBe(compressed.headers['content-length']);
    expect(head.headers['x-file-size']).toBe(String(glb.length));
    const identity = await raw('/cast/large.glb', 'gzip');
    expect(identity.headers['content-encoding']).toBeUndefined();
    expect(identity.body).toEqual(glb);
    expect((await req('/.glb-brotli/manifest.json')).status).toBe(404);
    const modified = Buffer.from('different GLB content '.repeat(300));
    writeFileSync(join(root, 'cast', 'large.glb'), modified);
    const rebuilt = startLocalGameServer({dist:root,port:0,minicoPort:upstream.port});
    try {
      const stale = await fetch(new URL('/cast/large.glb',rebuilt.url),{headers:{'Accept-Encoding':'br'}});
      expect(stale.headers.get('content-encoding')).toBeNull();
      expect(Buffer.from(await stale.arrayBuffer())).toEqual(modified);
    } finally { rebuilt.stop(true); writeFileSync(join(root,'cast','large.glb'),glb); }
  });
  test('preserves live health status and validates completion payloads', async () => {
    expect(await (await req('/minico/health')).json()).toEqual({status:'ok'});
    healthCode = 503; const offline = await req('/minico/health'); expect(offline.status).toBe(503); expect(await offline.json()).toEqual({status:'offline'}); healthCode=200;
    const good = await ask(); expect(good.status).toBe(200); expect(await good.json()).toEqual({content:'test reply'}); expect(calls.at(-1)).toEqual(body);
    expect((await ask({...body,n_predict:351})).status).toBe(400);
    expect((await ask({...body,stream:true})).status).toBe(400);
    expect((await ask({...body,slot_id:0})).status).toBe(400);
    expect((await ask({...body,prompt:'x'.repeat(32769)})).status).toBe(400);
    expect((await req('/minico/completion',{method:'POST',headers:{'Content-Type':'application/json'},body:'{bad'})).status).toBe(400);
    expect((await req('/minico/completion',{method:'POST',body:'{}'})).status).toBe(415);
    expect((await req('/minico/completion',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,prompt:'x'.repeat(150000)})})).status).toBe(413);
    expect((await req('/minico/completion')).status).toBe(405);
    expect((await req('/minico/health',{headers:{Origin:'https://example.invalid'}})).status).toBe(403);
    expect((await req('/minico/health',{headers:{Host:'example.invalid'}})).status).toBe(403);
    expect((await ask({...body,prompt:'redirect'})).status).toBe(502);
  });
  test('admits only one completion at a time and releases after response', async () => {
    const first = ask({...body,prompt:'held'});
    for (let i=0;i<50&&!held;i++) await Bun.sleep(10);
    expect(held).toBe(true);
    try { expect((await ask()).status).toBe(429); } finally { release(); }
    expect((await first).status).toBe(200);
    expect((await ask()).status).toBe(200);
  });
  test('times out an overdue inference and admits a later request', async () => {
    expect((await ask({...body,prompt:'timeout'})).status).toBe(504);
    expect((await ask()).status).toBe(200);
  });
});
