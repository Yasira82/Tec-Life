// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// The step-days report's BFF route (admin only; docs/C2_PATTERNS_DESIGN.md §10). The owner is the session; no query
// string is ever forwarded (no filter may narrow the report to one person); the service's 403 and 503 pass as they are.
const GW = 'https://api.example.com';
const req = (path: string, token?: string) =>
  new NextRequest(`http://localhost${path}`, { headers: token ? { Cookie: `tec_access_token=${token}` } : {} });
const gw = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body } as Response);
const load = () => import('@/app/api/bff/life/admin/step-days-distribution/route');
const PATH = '/api/bff/life/admin/step-days-distribution';

beforeEach(() => { vi.restoreAllMocks(); vi.resetModules(); process.env.API_GATEWAY_URL = GW; });

describe('GET /api/bff/life/admin/step-days-distribution', () => {
  it('forwarded to the service\'s own path with the session token', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(gw(200, { success: true, data: {} }));
    const res = await (await load()).GET(req(PATH, 'tok'));
    expect(res.status).toBe(200);
    expect(String(spy.mock.calls[0]![0])).toBe(`${GW}/api/identity/life/admin/step-days-distribution`);
    expect(new Headers((spy.mock.calls[0]![1] as RequestInit).headers).get('authorization')).toBe('Bearer tok');
  });

  it('any query string → 400, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    for (const q of ['?user=bob', '?window=7', '?a']) {
      expect((await (await load()).GET(req(`${PATH}${q}`, 'tok'))).status).toBe(400);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('no session → 401, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    expect((await (await load()).GET(req(PATH))).status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });

  it.each([403, 503])('the service\'s %i is passed on as it is', async (status) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(gw(status, { error: 'x' }));
    expect((await (await load()).GET(req(PATH, 'tok'))).status).toBe(status);
  });
});
