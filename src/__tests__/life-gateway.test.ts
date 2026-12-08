/**
 * forwardLife — the one door every /api/bff/life/* route goes through.
 *
 * Identity is the session token and nothing else. It used to add `x-user-id`
 * from the `tec_user` cookie (client-controlled; the gateway discards it) and
 * `x-internal-key` (the gateway adds it itself, and it marks the caller as a
 * SERVICE — a ServiceActor-gated Life route would have been open to every
 * signed-in user). Pinned here so neither comes back.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// `API_GATEWAY_URL` is read once, when the module loads — so load it AFTER the env is set.
type Forward = typeof import('../lib/bff/lifeGateway')['forwardLife'];
let forwardLife: Forward;

const req = (cookies: Record<string, string> = {}) => {
  const r = new NextRequest('http://life.test/api/bff/life/goals');
  for (const [k, v] of Object.entries(cookies)) r.cookies.set(k, v);
  return r;
};

const saved = { gw: process.env.API_GATEWAY_URL, secret: process.env.INTERNAL_SECRET };
beforeEach(async () => {
  process.env.API_GATEWAY_URL = 'http://gw.test';
  process.env.INTERNAL_SECRET = 'a-secret-that-must-not-be-forwarded-by-the-bff';
  vi.resetModules();
  ({ forwardLife } = await import('../lib/bff/lifeGateway'));
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ goals: [] }) })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  process.env.API_GATEWAY_URL = saved.gw;
  process.env.INTERNAL_SECRET = saved.secret;
});

describe('forwardLife', () => {
  it('401 without a session token — even with a tec_user cookie', async () => {
    const res = await forwardLife(req({ tec_user: encodeURIComponent('{"id":"u1"}') }), 'GET', '/api/identity/life/goals');
    expect(res.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends the token as the only identity — no x-user-id, no x-internal-key', async () => {
    const res = await forwardLife(
      req({ tec_access_token: 'tok', tec_user: encodeURIComponent('{"id":"someone-else"}') }),
      'GET', '/api/identity/life/goals',
    );
    expect(res.status).toBe(200);
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://gw.test/api/identity/life/goals');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok');
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('x-user-id');
    expect(Object.keys(headers).map((k) => k.toLowerCase())).not.toContain('x-internal-key');
    expect(JSON.stringify(init)).not.toContain(process.env.INTERNAL_SECRET);
  });

  it('a DELETE carries no JSON content type — Fastify 400s an empty JSON body (owner, 2026-10-18)', async () => {
    await forwardLife(req({ tec_access_token: 'tok' }), 'DELETE', '/api/identity/life/conversations/x');
    const [, del] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(Object.keys(del.headers as Record<string, string>).map((k) => k.toLowerCase())).not.toContain('content-type');
    expect(del.body).toBeUndefined();
    await forwardLife(req({ tec_access_token: 'tok' }), 'PUT', '/api/identity/life/conversations/x', { messages: [] });
    const [, put] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[1] as [string, RequestInit];
    expect((put.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('a signed-in user without the tec_user cookie is not turned away', async () => {
    const res = await forwardLife(req({ tec_access_token: 'tok' }), 'GET', '/api/identity/life/goals');
    expect(res.status).toBe(200);
  });

  // F1 (#155 rev. 5 §7.3): an expected refusal (403 — not an admin, or a consent that is off) was written with
  // console.error, so every person who opened Me added three runtime «errors». On Vercel console.warn is ALSO an
  // error level, so a 403 is written with console.info as `authorization_denied` — still in the logs for a
  // security review, out of the error groups. 401, 5xx and network failures stay errors. The status the service
  // decided is passed through untouched: no permission is decided here.
  describe('what a non-2xx answer is logged as', () => {
    const answer = (status: number) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status, json: async () => ({ error: 'X' }) })));
    const spies = () => ({ info: vi.spyOn(console, 'info').mockImplementation(() => {}), warn: vi.spyOn(console, 'warn').mockImplementation(() => {}), error: vi.spyOn(console, 'error').mockImplementation(() => {}) });
    afterEach(() => vi.restoreAllMocks());

    it('403 → info `authorization_denied` with the status, method and route; never error or warn; the 403 and its body pass through', async () => {
      answer(403);
      const s = spies();
      const res = await forwardLife(req({ tec_access_token: 'tok' }), 'GET', '/api/identity/life/admin/outcomes');
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'X' });
      expect(s.info).toHaveBeenCalledWith('[bff/life] authorization_denied:', 403, 'GET', '/api/identity/life/admin/outcomes');
      expect(s.error).not.toHaveBeenCalled();
      expect(s.warn).not.toHaveBeenCalled();
    });

    for (const status of [401, 500, 502, 503, 504]) {
      it(`${status} → still an error`, async () => {
        answer(status);
        const s = spies();
        const res = await forwardLife(req({ tec_access_token: 'tok' }), 'POST', '/api/identity/life/goals', {});
        expect(res.status).toBe(status);
        expect(s.error).toHaveBeenCalledWith('[bff/life] gateway error:', status, 'POST', '/api/identity/life/goals');
        expect(s.info).not.toHaveBeenCalled();
      });
    }

    it('a network failure → still an error, and 503', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNRESET'); }));
      const s = spies();
      const res = await forwardLife(req({ tec_access_token: 'tok' }), 'GET', '/api/identity/life/goals');
      expect(res.status).toBe(503);
      expect(s.error).toHaveBeenCalled();
      expect(s.info).not.toHaveBeenCalled();
    });
  });

  it('503 when the gateway is not configured, before any network call', async () => {
    process.env.API_GATEWAY_URL = '';
    vi.resetModules();
    const { forwardLife: fresh } = await import('../lib/bff/lifeGateway');
    const res = await fresh(req({ tec_access_token: 'tok' }), 'GET', '/api/identity/life/goals');
    expect(res.status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });
});
