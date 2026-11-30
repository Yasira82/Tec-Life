// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// C1-advanced — GET /api/bff/life/goals/last-progress (docs/C1_ADVANCED_DESIGN.md §7 «BFF»): forwards GET only,
// the owner from the session (a query naming someone else goes nowhere); 401 without a session, nothing forwarded.
const GW = 'https://api.example.com';
const req = (cookies?: Record<string, string>, url = 'http://localhost/api/bff/life/goals/last-progress') => {
  const headers: Record<string, string> = {};
  if (cookies) headers['Cookie'] = Object.entries(cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
  return new NextRequest(url, { method: 'GET', headers });
};
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data } as Response);

beforeEach(() => { vi.restoreAllMocks(); vi.resetModules(); process.env.API_GATEWAY_URL = GW; });

describe('last-progress BFF', () => {
  it('GET is forwarded to the life read, with the session token — and a ?user= in the URL is not passed on', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({ success: true, data: { goals: [] } }));
    const { GET } = await import('@/app/api/bff/life/goals/last-progress/route');
    const res = await GET(req({ tec_access_token: 'tok' }, 'http://localhost/api/bff/life/goals/last-progress?user=someone'));
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledOnce();
    const [url, init] = spy.mock.calls[0]!;
    expect(String(url)).toBe(`${GW}/api/identity/life/goals/last-progress`);
    expect((init as RequestInit).method ?? 'GET').toBe('GET');
    expect(new Headers((init as RequestInit).headers).get('authorization')).toBe('Bearer tok');
  });

  it('no session → 401, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const { GET } = await import('@/app/api/bff/life/goals/last-progress/route');
    expect((await GET(req())).status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });

  it('a read only: the route exports GET and nothing else', async () => {
    const mod = await import('@/app/api/bff/life/goals/last-progress/route');
    expect(Object.keys(mod).filter((k) => /^[A-Z]+$/.test(k))).toEqual(['GET']);
  });
});
