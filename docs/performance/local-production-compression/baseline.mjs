import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const MAX_BODY = 128 * 1024;
const MAX_PROMPT = 32 * 1024;
const ALLOWED = new Set(['prompt', 'json_schema', 'stop', 'n_predict', 'temperature', 'cache_prompt', 'seed', 'top_p', 'min_p', 'repeat_penalty', 'presence_penalty', 'frequency_penalty']);
const encoder = new TextEncoder();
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
  const files = staticFiles(resolve(dist));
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
      return new Response(request.method === 'HEAD' ? null : file, { headers: { ...headers, 'Content-Type': MIME[extname(filePath)] || file.type || 'application/octet-stream', 'Content-Length': String(file.size) } });
    },
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 4173);
  const minicoPort = Number(process.env.MINICO_PORT || 8080);
  const server = startLocalGameServer({ dist: process.env.DIST_DIR || 'dist', port, minicoPort });
  console.log(`The Empty Plinth local production server: ${server.url}`);
}
