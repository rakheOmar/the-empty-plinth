interface D1Result<T = Record<string, unknown>> {
  results: T[];
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<D1Result>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface CfProperties {
  country?: string;
  region?: string;
  city?: string;
}

interface Env {
  ASSETS: AssetsBinding;
  DB: D1Database;
  STATS_TOKEN?: string;
}

const ALLOWED_EVENTS = new Set([
  'session_start',
  'startup_ready',
  'route_view',
  'progress_milestone',
  'case_filed',
]);

const MAX_BODY_BYTES = 8192;

function clip(value: unknown, max = 200): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function finiteInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readStatsToken(request: Request): string {
  const header = request.headers.get('x-stats-token');
  if (header) return header.trim();
  const auth = request.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return '';
}

async function handleTrack(request: Request, env: Env): Promise<Response> {
  const length = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
    return new Response('Payload too large', { status: 413 });
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return new Response('Payload too large', { status: 413 });
  }

  let parsed: Record<string, unknown>;
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return new Response('Invalid JSON object', { status: 400 });
    }
    parsed = raw as Record<string, unknown>;
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }

  const id = clip(parsed.id, 128);
  const sessionId = clip(parsed.sessionId, 128);
  const eventType = clip(parsed.type, 40);
  const timestamp = clip(parsed.timestamp, 40) || new Date().toISOString();

  if (!id || !sessionId || !ALLOWED_EVENTS.has(eventType)) {
    return new Response('Invalid tracker event', { status: 400 });
  }

  const origin = parsed.origin && typeof parsed.origin === 'object' && !Array.isArray(parsed.origin)
    ? parsed.origin as Record<string, unknown>
    : {};
  const viewport = origin.viewport && typeof origin.viewport === 'object' && !Array.isArray(origin.viewport)
    ? origin.viewport as Record<string, unknown>
    : {};
  const queryFlags = Array.isArray(origin.queryFlags)
    ? origin.queryFlags.filter((f): f is string => typeof f === 'string').slice(0, 10)
    : [];
  const payload = parsed.payload && typeof parsed.payload === 'object' && !Array.isArray(parsed.payload)
    ? parsed.payload
    : {};

  const cf = (request as Request & { cf?: CfProperties }).cf;
  const country = clip(cf?.country, 8);
  const region = clip(cf?.region, 120);
  const city = clip(cf?.city, 120);

  await env.DB.prepare(
    `INSERT OR IGNORE INTO tracker_events (
      id, session_id, event_type, timestamp,
      referrer_host, landing_path, query_flags, locale, timezone,
      viewport_w, viewport_h, country, region, city, payload_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id,
    sessionId,
    eventType,
    timestamp,
    clip(origin.referrerHost, 160),
    clip(origin.landingPath, 200) || '/',
    JSON.stringify(queryFlags),
    clip(origin.locale, 32),
    clip(origin.timezone, 64),
    finiteInt(viewport.width),
    finiteInt(viewport.height),
    country,
    region,
    city,
    JSON.stringify(payload).slice(0, 2048),
  ).run();

  return new Response(null, { status: 204 });
}

async function handleStats(request: Request, env: Env): Promise<Response> {
  const expected = env.STATS_TOKEN?.trim();
  const provided = readStatsToken(request);
  if (!expected || !provided || !constantTimeEqual(expected, provided)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const [totals, byType, byCountry, byReferrer, recent] = await Promise.all([
    env.DB.prepare(
      `SELECT
        COUNT(*) AS totalEvents,
        COUNT(DISTINCT session_id) AS uniqueSessions,
        COUNT(DISTINCT CASE WHEN event_type = 'case_filed' THEN session_id END) AS casesFiled
      FROM tracker_events`,
    ).first<{ totalEvents: number; uniqueSessions: number; casesFiled: number }>(),
    env.DB.prepare(
      `SELECT event_type AS key, COUNT(*) AS count
       FROM tracker_events GROUP BY event_type ORDER BY count DESC`,
    ).all(),
    env.DB.prepare(
      `SELECT CASE WHEN country = '' THEN 'unknown' ELSE country END AS key,
              COUNT(DISTINCT session_id) AS sessions
       FROM tracker_events GROUP BY key ORDER BY sessions DESC LIMIT 20`,
    ).all(),
    env.DB.prepare(
      `SELECT CASE WHEN referrer_host = '' THEN 'direct' ELSE referrer_host END AS key,
              COUNT(DISTINCT session_id) AS sessions
       FROM tracker_events WHERE event_type = 'session_start'
       GROUP BY key ORDER BY sessions DESC LIMIT 20`,
    ).all(),
    env.DB.prepare(
      `SELECT event_type, session_id, country, region, city, referrer_host, timezone, payload_json, created_at
       FROM tracker_events ORDER BY created_at DESC LIMIT 25`,
    ).all(),
  ]);

  return new Response(JSON.stringify({
    totals: totals ?? { totalEvents: 0, uniqueSessions: 0, casesFiled: 0 },
    byType: byType.results,
    byCountry: byCountry.results,
    byReferrer: byReferrer.results,
    recent: recent.results,
  }, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/track' && request.method === 'POST') {
      return handleTrack(request, env);
    }
    if (url.pathname === '/stats' && request.method === 'GET') {
      return handleStats(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
