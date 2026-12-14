// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// B2 — the BFF routes (docs/B2_WORDS_RETURN_DESIGN.md §3, §4). Only the named fields go on; the owner is the
// session; the reset sends no kinds (tec-life-service reads them itself).
const GW = 'https://api.example.com';
const session = { tec_access_token: 'tok' };
const DAY = '2026-11-30';
const makeReq = (method: string, cookies?: Record<string, string>, body?: unknown) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cookies) headers['Cookie'] = Object.entries(cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; ');
  return new NextRequest('http://localhost/api/bff/life/x', { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
};
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data } as Response);
const sent = (spy: ReturnType<typeof vi.spyOn>) => ({ url: String(spy.mock.calls[0]?.[0]), body: JSON.parse(String((spy.mock.calls[0]?.[1] as RequestInit)?.body ?? 'null')) });

beforeEach(() => { vi.restoreAllMocks(); vi.resetModules(); process.env.API_GATEWAY_URL = GW; });

describe('words BFF', () => {
  it('PUT /words/hidden forwards exactly entry_id, kind, local_day — an owner in the body goes nowhere', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({}));
    const { PUT } = await import('@/app/api/bff/life/words/hidden/route');
    await PUT(makeReq('PUT', session, { entry_id: 'e1', kind: 'HELPED', local_day: DAY, user_id: 'u2' }));
    expect(sent(spy)).toEqual({ url: `${GW}/api/identity/life/words/hidden`, body: { entry_id: 'e1', kind: 'HELPED', local_day: DAY } });
  });

  it('a hide or an answer without local_day, or an unknown kind → 400, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const { PUT: hide } = await import('@/app/api/bff/life/words/hidden/route');
    const { PUT: answer } = await import('@/app/api/bff/life/journey/[id]/memory-answer/route');
    const params = Promise.resolve({ id: 'e1' });
    expect((await hide(makeReq('PUT', session, { entry_id: 'e1', kind: 'HELPED' }))).status).toBe(400);
    expect((await hide(makeReq('PUT', session, { entry_id: 'e1', kind: 'FEELINGS', local_day: DAY }))).status).toBe(400);
    expect((await answer(makeReq('PUT', session, { kind: 'HELPED', answer: 'STILL_USEFUL' }), { params })).status).toBe(400);
    expect((await answer(makeReq('PUT', session, { kind: 'HELPED', answer: 'MAYBE', local_day: DAY }), { params })).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('PUT memory-answer forwards kind, answer, local_day to the entry', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({}));
    const { PUT } = await import('@/app/api/bff/life/journey/[id]/memory-answer/route');
    await PUT(makeReq('PUT', session, { kind: 'WORDS', answer: 'NO_LONGER_USEFUL', local_day: DAY, entry_id: 'other' }), { params: Promise.resolve({ id: 'e1' }) });
    expect(sent(spy)).toEqual({ url: `${GW}/api/identity/life/journey/e1/memory-answer`, body: { kind: 'WORDS', answer: 'NO_LONGER_USEFUL', local_day: DAY } });
  });

  it('POST /words/reset sends NO kinds, whatever the page sends', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({}));
    const { POST } = await import('@/app/api/bff/life/words/reset/route');
    await POST(makeReq('POST', session, { kinds: ['HELPED', 'TRIGGERS'] }));
    expect(sent(spy)).toEqual({ url: `${GW}/api/identity/life/words/reset`, body: {} });
  });

  it('PUT /words/settings: the kinds only, a closed set', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({}));
    const { PUT } = await import('@/app/api/bff/life/words/settings/route');
    expect((await PUT(makeReq('PUT', session, { kinds: ['NOPE'] }))).status).toBe(400);
    await PUT(makeReq('PUT', session, { kinds: ['HELPED'], granted: true }));
    expect(sent(spy)).toEqual({ url: `${GW}/api/identity/life/words/settings`, body: { kinds: ['HELPED'] } });
  });

  it('no session → 401, nothing forwarded', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    const { POST } = await import('@/app/api/bff/life/words/reset/route');
    const { GET } = await import('@/app/api/bff/life/words/settings/route');
    expect((await POST(makeReq('POST'))).status).toBe(401);
    expect((await GET(makeReq('GET'))).status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
  });
});
