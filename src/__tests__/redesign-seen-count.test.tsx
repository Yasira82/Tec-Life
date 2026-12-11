/**
 * F3 (docs/REDESIGN_ROLLOUT_DESIGN.md §7.3): the server could not tell how many people got the redesign. The redesign
 * shell now sends `r_seen` to the aggregate counter at most once per UTC day per browser, so the owner's reading shows
 * browser-days — not people: no id is sent or kept, so distinct people cannot be counted. The marker kept in the
 * browser is a date, nothing else. When the browser cannot keep it, nothing is sent: an under-count, never an
 * over-count. The operator's own visits are not counted by the service (tec-core-backend).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import { SESSION_METRICS, countRedesignSeenToday, REDESIGN_SEEN_KEY } from '@/lib-client/life/sessionCounter';
import { SessionReading } from '../app/app/components/SessionReading';
import { sessionCopy } from '@/lib/life/session-copy';

const DAY = new Date('2026-12-10T09:00:00Z');
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let fetchMock: ReturnType<typeof vi.fn>;
const flush = () => new Promise((r) => setTimeout(r, 0));

// Web Locks as a browser has them: one holder at a time per name, in request order. Without them nothing is counted
// (its own test below), so every other test runs with these.
const serialLocks = () => {
  let queue: Promise<unknown> = Promise.resolve();
  const held: string[] = [];
  const request = vi.fn((name: string, cb: () => unknown) => {
    const run = queue.then(() => { held.push(name); return cb(); });
    queue = run.catch(() => undefined);
    return run;
  });
  return { held, request };
};
beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn(async () => ({ ok: true, status: 200 }) as Response);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('navigator', { ...navigator, locks: { request: serialLocks().request } });
});
// happy-dom's storage is not restored by restoreAllMocks: each storage spy is undone here, so one cannot leak into the next.
const storageSpies: { mockRestore: () => void }[] = [];
const spyStorage = <K extends 'getItem' | 'setItem'>(k: K) => { const sp = vi.spyOn(window.localStorage, k); storageSpies.push(sp); return sp; };
afterEach(() => { cleanup(); storageSpies.splice(0).forEach((sp) => sp.mockRestore()); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('countRedesignSeenToday', () => {
  it('sends r_seen, the metric and nothing else, to the counter route', async () => {
    countRedesignSeenToday(DAY);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/bff/life/session/count');
    expect(JSON.parse(init.body)).toEqual({ metric: 'r_seen' });
    expect(init).toMatchObject({ method: 'POST', keepalive: true });
  });

  it('once per UTC day: a second call the same day sends nothing; the next day sends again', async () => {
    countRedesignSeenToday(DAY); await flush();
    countRedesignSeenToday(new Date('2026-12-10T23:59:00Z')); await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    countRedesignSeenToday(new Date('2026-12-11T00:00:01Z')); await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('the marker, once counted, is the UTC date, nothing else (while the count is in flight: the date and a random token)', async () => {
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBe('2026-12-10');
    expect(Object.keys(localStorage)).toEqual([REDESIGN_SEEN_KEY]);
  });

  it('the date is written only when the count was accepted — a refused one (4xx) is tried on the next load', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 401 } as Response);
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBeNull();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400 } as Response); // e.g. a service without r_seen yet (#580)
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBeNull();
    countRedesignSeenToday(DAY); await flush();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBe('2026-12-10');
  });

  it('the service counted but the answer was lost → the reservation stands; a second load the same day sends nothing (re-review of #163)', async () => {
    let recorded = 0;
    fetchMock.mockImplementationOnce(async () => { recorded++; throw new TypeError('connection reset'); }); // counted server-side, answer lost
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)?.startsWith('2026-12-10~')).toBe(true);
    countRedesignSeenToday(new Date('2026-12-10T18:00:00Z')); await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(recorded).toBe(1);
    countRedesignSeenToday(new Date('2026-12-11T00:00:01Z')); await flush(); // the next UTC day counts again
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('a 5xx is an unknown outcome (the gateway may answer 502/504 after the service counted) → the reservation stands', async () => {
    for (const status of [500, 502, 503, 504]) {
      localStorage.clear(); fetchMock.mockClear();
      fetchMock.mockResolvedValueOnce({ ok: false, status } as Response);
      countRedesignSeenToday(DAY); await flush();
      countRedesignSeenToday(DAY); await flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(REDESIGN_SEEN_KEY)?.startsWith('2026-12-10~')).toBe(true);
    }
  });

  it('a browser that cannot keep the marker sends nothing — never a count on every load', async () => {
    spyStorage('getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => countRedesignSeenToday(DAY)).not.toThrow();
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('storage refuses the reservation → nothing is sent (review of #163: before, the count went first)', async () => {
    spyStorage('setItem').mockImplementation(() => { throw new Error('quota'); });
    countRedesignSeenToday(DAY); await flush();
    countRedesignSeenToday(DAY); await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('the count accepted but the date not writable → the reservation stands, and the next load sends nothing', async () => {
    const real = Storage.prototype.setItem;
    let calls = 0;
    spyStorage('setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      calls++;
      if (calls > 1) throw new Error('quota'); // the reservation is written; the date after the 200 is not
      return real.call(window.localStorage, k, v);
    });
    countRedesignSeenToday(DAY); await flush();
    countRedesignSeenToday(DAY); await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)?.startsWith('2026-12-10~')).toBe(true);
  });

  it('two tabs opening at once: one count — the second finds the first one\'s reservation while its count is in flight', async () => {
    let answer!: (r: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((r) => { answer = r; }));
    countRedesignSeenToday(DAY);
    countRedesignSeenToday(DAY); // the other tab, before the first count has been answered
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    answer({ ok: true, status: 200 } as Response); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBe('2026-12-10');
  });

  it('with Web Locks, the read-and-reserve runs under the origin\'s lock', async () => {
    const locks = serialLocks();
    vi.stubGlobal('navigator', { ...navigator, locks: { request: locks.request } });
    countRedesignSeenToday(DAY);
    countRedesignSeenToday(DAY);
    await flush(); await flush();
    expect(locks.held).toEqual(['life_r_seen', 'life_r_seen']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a browser without Web Locks sends nothing — no exclusive reservation, no count (re-review of #163)', async () => {
    vi.stubGlobal('navigator', { ...navigator, locks: undefined });
    countRedesignSeenToday(DAY); await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBeNull();
  });

  it('a lock request that fails sends nothing', async () => {
    vi.stubGlobal('navigator', { ...navigator, locks: { request: vi.fn(() => Promise.reject(new Error('denied'))) } });
    expect(() => countRedesignSeenToday(DAY)).not.toThrow();
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('only 400, 401, 403 and 429 release the day — each given before the count; every other 4xx keeps it (re-review of #163)', async () => {
    for (const status of [400, 401, 403, 429]) {
      localStorage.clear(); fetchMock.mockClear();
      fetchMock.mockResolvedValueOnce({ ok: false, status } as Response);
      countRedesignSeenToday(DAY); await flush();
      expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBeNull();
    }
    for (const status of [404, 408, 409, 413, 422]) {
      localStorage.clear(); fetchMock.mockClear();
      fetchMock.mockResolvedValueOnce({ ok: false, status } as Response);
      countRedesignSeenToday(DAY); await flush();
      countRedesignSeenToday(DAY); await flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(REDESIGN_SEEN_KEY)?.startsWith('2026-12-10~')).toBe(true);
    }
  });

  it('a count refused while reserved (4xx) releases the day — the next load tries again', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 429 } as Response);
    countRedesignSeenToday(DAY); await flush();
    countRedesignSeenToday(DAY); await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBe('2026-12-10');
  });

  it('never throws, whatever fetch does', () => {
    vi.stubGlobal('fetch', () => { throw new Error('no fetch'); });
    expect(() => countRedesignSeenToday(DAY)).not.toThrow();
  });

  it('r_seen is in the page\'s closed set, so the BFF route forwards it', () => {
    expect(SESSION_METRICS).toContain('r_seen');
  });

  it('the redesign shell counts itself INSIDE the sign-in gate, never at the door (D-T1-1)', () => {
    const shell = readFileSync('src/app/app/redesign/NewApp.tsx', 'utf8');
    const gated = shell.slice(shell.indexOf('<SignInGate>'), shell.indexOf('</SignInGate>'));
    expect(gated).toContain('<RedesignSeenToday />');
    // The one call is in RedesignSeenToday; nothing in NewApp's own body counts.
    expect(shell.match(/countRedesignSeenToday\(\)/g)).toHaveLength(1);
    expect(shell).toMatch(/export function RedesignSeenToday\(\) \{\n  useEffect\(\(\) => \{ countRedesignSeenToday\(\); \}, \[\]\);/);
  });
});

describe('the owner\'s reading shows it, by week, under 5 hidden', () => {
  const stub = (r_seen: number | null) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ data: {
    weeks: [{ week_start: '2026-12-07', counts: { s2_started: null, r_seen } }],
    total: {}, stage1: { m1: null, m6_clearer: null, m6_no: null, result: 'not_enough_data' },
  } }) }) as Response));

  it.each([['en'], ['ar']] as const)('%s: a row, browser-days not people', async (locale) => {
    const s = sessionCopy(locale);
    expect(s.readingRedesign).toBeTruthy();
    expect(sessionCopy('fr').readingRedesign).toBe(sessionCopy('en').readingRedesign);   // admin copy: en + ar only
  });

  it('the count, and «fewer than 5» under 5', async () => {
    const s = sessionCopy('en');
    stub(12);
    render(<SessionReading />);
    expect((await screen.findByText(new RegExp(`^${escape(s.readingRedesign)}`))).textContent).toContain('12');
    cleanup();
    stub(null);
    render(<SessionReading />);
    expect((await screen.findByText(new RegExp(`^${escape(s.readingRedesign)}`))).textContent).toContain(s.readingFewer);
  });
});
