// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// C2 · Life Patterns — the BFF routes (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §3.2; owner review of #553: the codes
// must reach the screen unchanged through the BFF). The owner is the session; no query string is ever forwarded;
// the service's 403 { code } is passed on as it is; and a summary's kept_day travels, validated.
const GW = 'https://api.example.com';
const session = { tec_access_token: 'tok' };
const req = (path: string, method = 'GET', cookies?: Record<string, string>, body?: unknown) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cookies) headers['Cookie'] = Object.entries(cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
  return new NextRequest(`http://localhost${path}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
};
const gw = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body } as Response);

beforeEach(() => { vi.restoreAllMocks(); vi.resetModules(); process.env.API_GATEWAY_URL = GW; });

describe.each(['days', 'settings'])('GET /api/bff/life/patterns/%s', (r) => {
  const load = () => import(`@/app/api/bff/life/patterns/${r}/route`) as Promise<{ GET: (q: NextRequest) => Promise<Response> }>;

  it('forwarded to the service\'s own path with the session token', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(gw(200, { success: true, data: {} }));
    const res = await (await load()).GET(req(`/api/bff/life/patterns/${r}`, 'GET', session));
    expect(res.status).toBe(200);
    expect(String(spy.mock.calls[0]![0])).toBe(`${GW}/api/identity/life/patterns/${r}`);
    expect(new Headers((spy.mock.calls[0]![1] as RequestInit).headers).get('authorization')).toBe('Bearer tok');
  });

  it('any query string → 400, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    for (const q of ['?days=7', '?user=bob', '?']) {
      const res = await (await load()).GET(req(`/api/bff/life/patterns/${r}${q}`, 'GET', session));
      if (q === '?') continue;                                   // a bare «?» carries no parameter
      expect(res.status).toBe(400);
    }
    expect(spy.mock.calls.filter((c) => String(c[0]).includes('?'))).toEqual([]);
  });

  it('no session → 401, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    expect((await (await load()).GET(req(`/api/bff/life/patterns/${r}`))).status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });

  it('a read only: GET and nothing else', async () => {
    expect(Object.keys(await load()).filter((k) => /^[A-Z]+$/.test(k))).toEqual(['GET']);
  });
});

describe('the refusal codes pass through the BFF unchanged (status AND body)', () => {
  it.each([{ code: 'DISCOVERIES_OFF' }, { code: 'JOURNEY_OFF' }])('403 %o', async (body) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(gw(403, body));
    const { GET } = await import('@/app/api/bff/life/patterns/days/route');
    const res = await GET(req('/api/bff/life/patterns/days', 'GET', session));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual(body);
  });
});

describe('POST /api/bff/life/journey — kept_day (D7)', () => {
  const draft = { problem: 'p', understanding: 'u', step: 's' };

  it('travels when sent; is not invented when absent', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(gw(200, {}));
    const { POST } = await import('@/app/api/bff/life/journey/route');
    await POST(req('/api/bff/life/journey', 'POST', session, { ...draft, kept_day: '2026-11-30', user_id: 'other' }));
    expect(JSON.parse(String((spy.mock.calls[0]![1] as RequestInit).body))).toEqual({ ...draft, kept_day: '2026-11-30' });
    await POST(req('/api/bff/life/journey', 'POST', session, draft));
    expect(JSON.parse(String((spy.mock.calls[1]![1] as RequestInit).body))).toEqual(draft);
  });

  it('a malformed kept_day → 400, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const { POST } = await import('@/app/api/bff/life/journey/route');
    for (const kept_day of ['30-11-2026', '2026-11-30T10:00', 20261130]) {
      expect((await POST(req('/api/bff/life/journey', 'POST', session, { ...draft, kept_day }))).status).toBe(400);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('the service\'s 400 about kept_day reaches the phone as it is (so it can keep the summary without the day)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(gw(400, { statusCode: 400, message: 'kept_day: Only today can be answered' }));
    const { POST } = await import('@/app/api/bff/life/journey/route');
    const res = await POST(req('/api/bff/life/journey', 'POST', session, { ...draft, kept_day: '2026-11-30' }));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/^kept_day/);
  });
});
