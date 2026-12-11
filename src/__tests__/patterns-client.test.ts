/**
 * C2 · Life Patterns — the browser side (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §3.2, §4.1). The two refusals are read
 * only when the body is EXACTLY { code } with one of the two codes; everything else is unknown. The switch's state
 * comes from its own read. A summary carries the phone's day AT THE TAP, and a refused day never costs the summary.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { refusalOf, readPatternDays, readPatternsSettings, setDiscoveries } from '@/lib-client/life/patterns';
import { keepEntry } from '@/lib-client/life/journey';

const reply = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body, clone() { return this; } } as unknown as Response);
const stub = (...answers: (Response | Error)[]) => {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(u), init });
    const a = answers.shift()!;
    if (a instanceof Error) throw a;
    return a;
  }));
  return calls;
};
afterEach(() => vi.unstubAllGlobals());

const valid = { complete: true, window_start: '2026-10-02', window_end: '2026-11-30', summaries: [], answered: [] };

describe('§3.2 — reading the refusals', () => {
  it('exactly { code: DISCOVERIES_OFF } → off; exactly { code: JOURNEY_OFF } → journey off', () => {
    expect(refusalOf(403, { code: 'DISCOVERIES_OFF' })).toBe('off');
    expect(refusalOf(403, { code: 'JOURNEY_OFF' })).toBe('journey_off');
  });

  it.each([
    [403, { code: 'OTHER' }], [403, { code: 'DISCOVERIES_OFF', extra: 1 }], [403, { message: 'Forbidden' }], [403, {}],
    [403, null], [403, ['DISCOVERIES_OFF']], [403, 'DISCOVERIES_OFF'], [401, { code: 'DISCOVERIES_OFF' }], [500, { code: 'JOURNEY_OFF' }],
  ])('%s %o → not a refusal', (status, body) => {
    expect(refusalOf(status, body)).toBeNull();
  });

  it.each([
    ['off', reply(403, { code: 'DISCOVERIES_OFF' }), 'off'],
    ['journey off', reply(403, { code: 'JOURNEY_OFF' }), 'journey_off'],
    ['another 403', reply(403, { statusCode: 403, message: 'Forbidden' }), 'unknown'],
    ['401', reply(401, { error: 'Unauthorized' }), 'unknown'],
    ['5xx', reply(503, { error: 'Service unavailable' }), 'unknown'],
    ['a network error', new Error('offline'), 'unknown'],
    ['200 but complete: false', reply(200, { success: true, data: { ...valid, complete: false } }), 'unknown'],
    ['200 with no data', reply(200, { success: true }), 'unknown'],
    ['200, the contract', reply(200, { success: true, data: valid }), 'ok'],
  ])('the days read: %s → %s', async (_n, answer, kind) => {
    const calls = stub(answer);
    expect((await readPatternDays()).kind).toBe(kind);
    expect(calls[0]!.url).toBe('/api/bff/life/patterns/days');
  });

  it('the switch reads its own route — never the days read; anything but a boolean is unread', async () => {
    let calls = stub(reply(200, { success: true, data: { granted: true } }));
    expect(await readPatternsSettings()).toEqual({ granted: true });
    expect(calls.map((c) => c.url)).toEqual(['/api/bff/life/patterns/settings']);
    for (const bad of [reply(200, { data: { granted: 'yes' } }), reply(500, {}), new Error('x')]) {
      calls = stub(bad);
      expect(await readPatternsSettings()).toBeNull();
    }
  });

  it('turning it on or off is the consent, through /consent with DISCOVERIES only', async () => {
    const calls = stub(reply(200, {}));
    expect(await setDiscoveries(true)).toBe(true);
    expect(calls[0]!.url).toBe('/api/bff/life/consent');
    expect(calls[0]!.init!.method).toBe('PUT');
    expect(JSON.parse(String(calls[0]!.init!.body))).toEqual({ consent: { DISCOVERIES: true } });
  });
});

describe('§4.1 — kept_day: the phone\'s day at the tap', () => {
  const draft = { problem: 'p', understanding: 'u', step: null };
  const entry = { id: 'e1', problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: '2026-11-30T21:59:00.000Z' };

  it('the day is read when keeping is asked for — across midnight it is the day of the tap', async () => {
    let calls = stub(reply(200, { success: true, data: { entry } }));
    await keepEntry(draft, new Date(2026, 10, 30, 23, 59));
    expect(JSON.parse(String(calls[0]!.init!.body)).kept_day).toBe('2026-11-30');
    calls = stub(reply(200, { success: true, data: { entry } }));
    await keepEntry(draft, new Date(2026, 11, 1, 0, 1));
    expect(JSON.parse(String(calls[0]!.init!.body)).kept_day).toBe('2026-12-01');
  });

  it('a day the service refuses (a phone more than a day off) → kept again WITHOUT the day: the summary is never lost', async () => {
    const calls = stub(reply(400, { statusCode: 400, message: 'kept_day: Only today can be answered' }), reply(200, { success: true, data: { entry } }));
    expect(await keepEntry(draft, new Date(2026, 10, 30, 12))).toEqual(entry);
    expect(calls).toHaveLength(2);
    expect(JSON.parse(String(calls[1]!.init!.body))).toEqual(draft);
  });

  it('any other 400 is not retried (the summary itself was refused)', async () => {
    const calls = stub(reply(400, { error: 'VALIDATION_ERROR' }));
    expect(await keepEntry(draft, new Date(2026, 10, 30, 12))).toBeNull();
    expect(calls).toHaveLength(1);
  });
});
