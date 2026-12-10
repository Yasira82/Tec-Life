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

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn(async () => ({ ok: true, status: 200 }) as Response);
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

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

  it('the marker is the UTC date, nothing else', async () => {
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBe('2026-12-10');
    expect(Object.keys(localStorage)).toEqual([REDESIGN_SEEN_KEY]);
  });

  it('the marker is written only when the count was accepted — a refused or lost one is tried on the next load', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 401 } as Response);
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBeNull();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBeNull();
    countRedesignSeenToday(DAY); await flush();
    expect(localStorage.getItem(REDESIGN_SEEN_KEY)).toBe('2026-12-10');
  });

  it('a browser that cannot keep the marker sends nothing — never a count on every load', async () => {
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => countRedesignSeenToday(DAY)).not.toThrow();
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never throws, whatever fetch does', () => {
    vi.stubGlobal('fetch', () => { throw new Error('no fetch'); });
    expect(() => countRedesignSeenToday(DAY)).not.toThrow();
  });

  it('r_seen is in the page\'s closed set, so the BFF route forwards it', () => {
    expect(SESSION_METRICS).toContain('r_seen');
  });

  it('the redesign shell counts itself on mount', () => {
    const shell = readFileSync('src/app/app/redesign/NewApp.tsx', 'utf8');
    expect(shell).toMatch(/useEffect\(\(\) => \{ countRedesignSeenToday\(\); \}, \[\]\)/);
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
