import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { extname, join, resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const MAX_BODY = 128 * 1024;
const MAX_PROMPT = 32 * 1024;
const ALLOWED = new Set(['prompt', 'json_schema', 'stop', 'n_predict', 'temperature', 'cache_prompt', 'seed', 'top_p', 'min_p', 'repeat_penalty', 'presence_penalty', 'frequency_penalty']);
const encoder = new TextEncoder();
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.wasm', '.json', '.svg', '.md']);
const COMPRESSION_MAX = 2 * 1024 * 1024;
const COMPRESSION_BUDGET = 8 * 1024 * 1024;
const GLB_MAX = 8 * 1024 * 1024;
const GLB_BUDGET = 64 * 1024 * 1024;
const GLB_DIRECTORY = '.glb-brotli';
const sha = data => createHash('sha256').update(data).digest('hex');
const hashPattern = /^[a-f0-9]{64}$/;
const regular = path => { try { const stat = lstatSync(path); return stat.isFile() ? stat : null; } catch { return null; } };
const directory = path => { try { return lstatSync(path).isDirectory(); } catch { return false; } };
const STATIC_ROOTS = new Set(['assets', 'cast', 'fallback', 'audio']);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8' };
const headers = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const fail = (status, error, extra = {}) => Response.json({ error }, { status, headers: { ...headers, ...extra } });

function staticFiles(root) {
  const files = new Map();
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!prefix && entry.name !== 'index.html' && !STATIC_ROOTS.has(entry.name)) continue;
      const absolute = join(dir, entry.name);
      const route = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) walk(absolute, route);
      else if (entry.isFile()) files.set(route, absolute);
    }
  };
  walk(root, '');
  if (!files.has('/index.html')) throw Error('Build dist first: bun run build.');
  const html = readFileSync(files.get('/index.html'), 'utf8');
  const entry = html.match(/<script[^>]+src=["'](\/assets\/[^"'?]+\.js)["']/i)?.[1];
  if (!entry || !files.has(entry) || html.includes('/src/')) throw Error('DIST_DIR must contain the built production app.');
  files.set('/', files.get('/index.html'));
  return files;
}

function compressedFiles(files) {
  const variants = new Map();
  let remaining = COMPRESSION_BUDGET;
  for (const path of new Set(files.values())) {
    if (!COMPRESSIBLE.has(extname(path))) continue;
    const file = Bun.file(path);
    if (file.size < 1024 || file.size > COMPRESSION_MAX || file.size > remaining) continue;
    remaining -= file.size;
    const body = readFileSync(path);
    const gzip = gzipSync(body, { level: 6 });
    const br = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });
    const encodings = new Map();
    if (br.length < body.length) encodings.set('br', br);
    if (gzip.length < body.length) encodings.set('gzip', gzip);
    if (encodings.size) variants.set(path, encodings);
  }
  return variants;
}

function glbRoutes(files) {
  return [...files].filter(([route]) => /^\/(?:assets\/desk-(?:desktop|mobile)|cast\/[^/]+)\.glb$/.test(route));
}

function atomicWrite(path, bytes) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, bytes, { flag: 'wx' });
  renameSync(temporary, path);
}

export function prepareGlbSidecars(dist = 'dist') {
  const root = resolve(dist), files = staticFiles(root), output = join(root, GLB_DIRECTORY);
  if (!directory(output)) mkdirSync(output);
  const manifest = {};
  let remaining = GLB_BUDGET, originalBytes = 0, compressedBytes = 0;
  for (const [route, path] of glbRoutes(files)) {
    const stat = regular(path);
    if (!stat || stat.size > GLB_MAX || stat.size > remaining) continue;
    remaining -= stat.size;
    const original = readFileSync(path);
    const encoded = brotliCompressSync(original, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });
    if (encoded.length >= original.length) continue;
    const source = sha(original), digest = sha(encoded);
    atomicWrite(join(output, `${source}.br`), encoded);
    manifest[route] = { source, digest };
    originalBytes += original.length; compressedBytes += encoded.length;
  }
  atomicWrite(join(output, 'manifest.json'), JSON.stringify(manifest));
  return { files: Object.keys(manifest).length, originalBytes, compressedBytes };
}

function glbSidecars(root, files, variants) {
  const output = join(root, GLB_DIRECTORY), manifestPath = join(output, 'manifest.json');
  if (!directory(output)) return;
  const manifestStat = regular(manifestPath);
  if (!manifestStat || manifestStat.size > 64 * 1024) return;
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { return; }
  if (!object(manifest)) return;
  let remaining = GLB_BUDGET;
  for (const [route, path] of glbRoutes(files)) {
    const saved = manifest[route], stat = regular(path);
    if (!object(saved) || typeof saved.source !== 'string' || typeof saved.digest !== 'string' || !hashPattern.test(saved.source) || !hashPattern.test(saved.digest) || !stat || stat.size > GLB_MAX || stat.size > remaining) continue;
    remaining -= stat.size;
    const encoded = join(output, `${saved.source}.br`), encodedStat = regular(encoded);
    if (!encodedStat || encodedStat.size >= stat.size) continue;
    try {
      if (sha(readFileSync(path)) !== saved.source || sha(readFileSync(encoded)) !== saved.digest) continue;
      variants.set(path, new Map([['br', Bun.file(encoded)]]));
    } catch { continue; }
  }
}

function negotiateEncoding(header, variants) {
  if (!header?.trim()) return 'identity';
  const quality = new Map();
  for (const item of header.split(',')) {
    const [coding, ...params] = item.trim().toLowerCase().split(';');
    if (!coding) continue;
    const q = params.length === 0 ? 1 : params.length === 1 && /^\s*q\s*=\s*(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)\s*$/.test(params[0]) ? Number(params[0].split('=')[1]) : 0;
    quality.set(coding.trim(), Math.max(quality.get(coding.trim()) ?? 0, q));
  }
  const choices = [...(variants?.keys() ?? [])].map(coding => [coding, quality.get(coding) ?? quality.get('*') ?? 0]);
  const identity = quality.get('identity') ?? (quality.get('*') === 0 ? 0 : undefined);
  if (identity !== undefined) choices.push(['identity', identity]);
  choices.sort((a, b) => b[1] - a[1]);
  if (choices[0]?.[1] > 0) return choices[0][0];
  return identity === 0 ? null : 'identity';
}

function allowedCompletion(value) {
  if (!object(value) || Object.keys(value).some(key => !ALLOWED.has(key))) return false;
  if (typeof value.prompt !== 'string' || !value.prompt.trim() || encoder.encode(value.prompt).length > MAX_PROMPT || !object(value.json_schema)) return false;
  if (!Array.isArray(value.stop) || value.stop.length !== 1 || value.stop[0] !== '<|im_end|>' || !integer(value.n_predict, 1, 350) || !finite(value.temperature, 0, 2) || typeof value.cache_prompt !== 'boolean') return false;
  return (value.seed === undefined || integer(value.seed, 0, 2147483647)) &&
    (value.top_p === undefined || finite(value.top_p, 0, 1)) &&
    (value.min_p === undefined || finite(value.min_p, 0, 1)) &&
    (value.repeat_penalty === undefined || finite(value.repeat_penalty, 0, 3)) &&
    (value.presence_penalty === undefined || finite(value.presence_penalty, -2, 2)) &&
    (value.frequency_penalty === undefined || finite(value.frequency_penalty, -2, 2));
}

export function startLocalGameServer({ dist = 'dist', port = 4173, minicoPort = 8080, healthTimeout = 2800, completionTimeout = 58000 } = {}) {
  if (!integer(port, 0, 65535) || !integer(minicoPort, 1, 65535)) throw Error('Invalid port.');
  const root = resolve(dist), files = staticFiles(root);
  const variants = compressedFiles(files);
  glbSidecars(root, files, variants);
  const upstream = `http://127.0.0.1:${minicoPort}`;
  let completing = false;

  async function forward(request, route, timeout, body) {
    const timer = AbortSignal.timeout(timeout);
    const signal = AbortSignal.any([request.signal, timer]);
    try {
      const response = await fetch(upstream + route, { method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body, redirect: 'error', signal });
      const value = await response.json();
      return Response.json(value, { status: response.status, headers });
    } catch {
      return fail(timer.aborted ? 504 : 502, timer.aborted ? 'Minico request timed out.' : 'Local Minico unavailable.');
    }
  }

  return Bun.serve({ hostname: '127.0.0.1', port, idleTimeout: 70, maxRequestBodySize: MAX_BODY,
    async fetch(request, localServer) {
      const url = new URL(request.url);
      const host = request.headers.get('Host')?.toLowerCase();
      const localHosts = new Set([`127.0.0.1:${localServer.port}`, `localhost:${localServer.port}`]);
      if (localServer.port === 80) { localHosts.add('127.0.0.1'); localHosts.add('localhost'); }
      if (!localHosts.has(host) || !['127.0.0.1', 'localhost'].includes(url.hostname)) return fail(403, 'Local host required.');
      let route;
      try { route = decodeURIComponent(url.pathname); } catch { return fail(400, 'Invalid path.'); }
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) return fail(403, 'Same-origin request required.');
      if (route === '/minico/health') {
        if (request.method !== 'GET') return fail(405, 'GET required.', { Allow: 'GET' });
        return forward(request, '/health', healthTimeout);
      }
      if (route === '/minico/completion') {
        if (request.method !== 'POST') return fail(405, 'POST required.', { Allow: 'POST' });
        if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return fail(415, 'JSON required.');
        if (completing) return fail(429, 'An interview is already running.', { 'Retry-After': '2' });
        let value, body;
        try { body = await request.text(); if (encoder.encode(body).length > MAX_BODY) return fail(413, 'Request is too large.'); value = JSON.parse(body); } catch { return fail(400, 'Invalid JSON.'); }
        if (!allowedCompletion(value)) return fail(400, 'Unsupported or invalid interview request.');
        if (completing) return fail(429, 'An interview is already running.', { 'Retry-After': '2' });
        completing = true;
        try { return await forward(request, '/completion', completionTimeout, JSON.stringify(value)); }
        finally { completing = false; }
      }
      if (route.startsWith('/minico/')) return fail(404, 'Unknown model route.');
      if (request.method !== 'GET' && request.method !== 'HEAD') return fail(405, 'GET or HEAD required.', { Allow: 'GET, HEAD' });
      const filePath = files.get(route);
      if (!filePath) return fail(404, 'Not found.');
      const file = Bun.file(filePath);
      const options = variants.get(filePath);
      const encoding = negotiateEncoding(request.headers.get('Accept-Encoding'), options);
      const vary = { Vary: 'Accept-Encoding' };
      if (encoding === null) return fail(406, 'No acceptable representation.', vary);
      const compressed = options?.get(encoding);
      const body = compressed ?? file;
      return new Response(request.method === 'HEAD' ? null : body, { headers: { ...headers, ...vary, 'Content-Type': MIME[extname(filePath)] || file.type || 'application/octet-stream', 'Content-Length': String(compressed?.length ?? compressed?.size ?? file.size), ...(compressed ? { 'Content-Encoding': encoding, ...(extname(filePath) === '.glb' ? { 'X-File-Size': String(file.size) } : {}) } : {}) } });
    },
  });
}

if (import.meta.main && process.argv[2] === '--precompress-glb') {
  console.log(JSON.stringify(prepareGlbSidecars(process.env.DIST_DIR || 'dist')));
} else if (import.meta.main) {
  const port = Number(process.env.PORT || 4173);
  const minicoPort = Number(process.env.MINICO_PORT || 8080);
  const server = startLocalGameServer({ dist: process.env.DIST_DIR || 'dist', port, minicoPort });
  console.log(`The Empty Plinth local production server: ${server.url}`);
}
