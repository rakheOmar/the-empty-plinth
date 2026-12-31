import { describe, expect, it, vi } from 'vitest';
import worker from '../../worker/index';

function mockEnv(statsToken = 'secret-token') {
  const inserted: unknown[][] = [];
  const prepare = vi.fn((sql: string) => ({
    bind: (...values: unknown[]) => ({
      run: async () => {
        if (sql.startsWith('INSERT')) inserted.push(values);
        return { results: [] };
      },
      first: async () => ({ totalEvents: inserted.length, uniqueSessions: 1, casesFiled: 0 }),
      all: async () => ({ results: [] }),
    }),
    run: async () => ({ results: [] }),
    first: async () => ({ totalEvents: inserted.length, uniqueSessions: 1, casesFiled: 0 }),
    all: async () => ({ results: [] }),
  }));
  const assetsFetch = vi.fn(async () => new Response('<html>app</html>', { status: 200 }));
  return {
    env: { DB: { prepare }, ASSETS: { fetch: assetsFetch }, STATS_TOKEN: statsToken },
    inserted,
    assetsFetch,
  };
}

describe('Cloudflare tracker worker', () => {
  it('stores valid /track events with Cloudflare edge geo and rejects invalid ones', async () => {
    const { env, inserted } = mockEnv();
    const req = new Request('https://plinth.example/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'evt-1',
        sessionId: 'sess-1',
        type: 'session_start',
        timestamp: '2026-12-31T12:00:00Z',
        origin: { referrerHost: 'github.com', landingPath: '/', queryFlags: ['render'], locale: 'en-IN', timezone: 'Asia/Kolkata', viewport: { width: 1280, height: 720 } },
        payload: {},
      }),
    });
    Object.defineProperty(req, 'cf', { value: { country: 'IN', region: 'MH', city: 'Mumbai' } });

    const res = await worker.fetch(req, env);
    expect(res.status).toBe(204);
    expect(inserted).toHaveLength(1);
    expect(inserted[0].slice(11, 14)).toEqual(['IN', 'MH', 'Mumbai']);

    const bad = await worker.fetch(new Request('https://plinth.example/track', {
      method: 'POST',
      body: JSON.stringify({ id: 'evt-2', sessionId: 'sess-1', type: 'evil_event' }),
    }), env);
    expect(bad.status).toBe(400);
    expect(inserted).toHaveLength(1);
  });

  it('protects GET /stats with STATS_TOKEN and falls through static assets', async () => {
    const { env, assetsFetch } = mockEnv('top-secret');
    expect((await worker.fetch(new Request('https://plinth.example/stats'), env)).status).toBe(401);
    expect((await worker.fetch(new Request('https://plinth.example/stats', {
      headers: { Authorization: 'Bearer wrong' },
    }), env)).status).toBe(401);

    const ok = await worker.fetch(new Request('https://plinth.example/stats', {
      headers: { Authorization: 'Bearer top-secret' },
    }), env);
    expect(ok.status).toBe(200);
    const json = await ok.json();
    expect(json).toHaveProperty('totals');

    const staticRes = await worker.fetch(new Request('https://plinth.example/'), env);
    expect(staticRes.status).toBe(200);
    expect(assetsFetch).toHaveBeenCalledTimes(1);
  });
});
