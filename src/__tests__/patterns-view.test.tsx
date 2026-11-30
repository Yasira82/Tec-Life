/**
 * C2 · Life Patterns on the screens (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §5, §5.1, §6, §7, §9). My mirror: off,
 * journey off and unknown show NOTHING; «not enough» is one line with no number; «preliminary» is the two counts as
 * counts, «first observation», the caution, and «How do we know this?». Me: the switch reads its own route, writes
 * the consent, says when the journey is off, and fails to a retry — never a guessed switch. And the words in 12
 * languages: the placeholders, no percentage, no judgement.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { LocaleProvider } from '@/lib/i18n';
import { LOCALES } from '@/lib/i18n/locales';
import { PatternsCard } from '../app/app/redesign/mirror/PatternsCard';
import { MePatterns } from '../app/app/redesign/me/MePatterns';
import { patternsCopy, PATTERNS_COPY_LOCALES } from '@/lib/life/patterns-copy';
import { shiftDay } from '@/lib/life/step-week';

const k = patternsCopy('en');
const json = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body } as Response);

// A comparison that passes the gate, dated around «now» so the observation is current.
const today = new Date().toISOString().slice(0, 10);
const day = (n: number) => shiftDay(today, -n);
const passing = () => {
  const sums = [30, 27, 24, 21, 18].map((n) => ({ id: `s${n}`, kept_day: day(n), created_at: null }));
  const after = [29, 26, 23, 20, 17].map((n, i) => ({ entry_id: 'e1', day: day(n), answer: i < 4 ? 'DONE' : 'PARTLY' }));
  const other = [10, 9, 8, 7, 6].map((n, i) => ({ entry_id: 'e1', day: day(n), answer: i < 2 ? 'DONE' : 'NOT_YET' }));
  return { complete: true, window_start: day(59), window_end: today, summaries: sums, answered: [...after, ...other] };
};

let days: () => Response; let settings: () => Response; let consent: () => Response;
let calls: { url: string; method: string; body?: string }[];
beforeEach(() => {
  calls = [];
  days = () => json(403, { code: 'DISCOVERIES_OFF' });
  settings = () => json(200, { success: true, data: { granted: false } });
  consent = () => json(200, { success: true, data: { consent: [{ category: 'JOURNEY', granted: true }] } });
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET';
    calls.push({ url, method, body: init?.body as string | undefined });
    if (url === '/api/bff/life/patterns/days') return days();
    if (url === '/api/bff/life/patterns/settings') return settings();
    if (url === '/api/bff/life/consent') return method === 'PUT' ? json(200, {}) : consent();
    return json(200, {});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const settle = () => waitFor(() => expect(calls.some((c) => c.url === '/api/bff/life/patterns/days')).toBe(true));

describe('My mirror — the card', () => {
  it.each([
    ['off', () => json(403, { code: 'DISCOVERIES_OFF' })],
    ['journey off', () => json(403, { code: 'JOURNEY_OFF' })],
    ['unknown: another 403', () => json(403, { message: 'Forbidden' })],
    ['unknown: 503', () => json(503, {})],
    ['unknown: not complete', () => json(200, { success: true, data: { ...passing(), complete: false } })],
  ])('%s → nothing is shown', async (_n, answer) => {
    days = answer;
    const { container } = render(<PatternsCard />);
    await settle();
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });

  it('not enough → one quiet line, and NO number at all (no count, no target)', async () => {
    days = () => json(200, { success: true, data: { ...passing(), summaries: [] } });
    render(<PatternsCard />);
    const card = await screen.findByTestId('mirror-patterns');
    expect(card.getAttribute('data-state')).toBe('not_enough');
    expect(card.textContent).toContain(k.notEnough);
    expect(card.textContent).not.toMatch(/[0-9٠-٩]/);
    expect(card.querySelector('[role="progressbar"], progress')).toBeNull();
  });

  it('preliminary → the two counts as counts, «first observation», the caution; no percentage', async () => {
    days = () => json(200, { success: true, data: passing() });
    render(<PatternsCard />);
    const card = await screen.findByTestId('mirror-patterns');
    expect(card.getAttribute('data-state')).toBe('preliminary');
    expect(screen.getByTestId('patterns-preliminary').textContent).toBe(k.preliminary);
    expect(screen.getByTestId('patterns-after').textContent).toBe('Days right after you kept a summary: 5. You did your step on 4 of them.');
    expect(screen.getByTestId('patterns-other').textContent).toBe('Your other days: 5. You did your step on 2 of them.');
    expect(screen.getByTestId('patterns-caution').textContent).toBe(k.caution);
    expect(card.textContent).not.toMatch(/%|better|more|because/i);
  });

  it('«How do we know this?» opens the rule, the period, every counted day with its group, answer and summary day', async () => {
    days = () => json(200, { success: true, data: passing() });
    render(<PatternsCard />);
    fireEvent.click((await screen.findByTestId('patterns-how')).querySelector('summary')!);
    const rec = screen.getByTestId('patterns-records');
    expect(rec.textContent).toContain(k.rule);
    expect(rec.textContent).toContain(k.review);
    expect(screen.getByTestId('patterns-days-after').querySelectorAll('li')).toHaveLength(5);
    expect(screen.getByTestId('patterns-days-other').querySelectorAll('li')).toHaveLength(5);
    expect(screen.getByTestId('patterns-days-after').textContent).toContain('Summary kept on');
    expect(screen.queryByTestId('patterns-left-out')).toBeNull();
  });

  it('days left out because a summary\'s day is unknown are counted under «How do we know this?»', async () => {
    const d = passing();
    d.summaries.push({ id: 'old', kept_day: null as never, created_at: `${day(3)}T12:00:00.000Z` as never });
    d.answered.push({ entry_id: 'e2', day: day(2), answer: 'DONE' }, { entry_id: 'e2', day: day(1), answer: 'DONE' });
    days = () => json(200, { success: true, data: d });
    render(<PatternsCard />);
    fireEvent.click((await screen.findByTestId('patterns-how')).querySelector('summary')!);
    expect(screen.getByTestId('patterns-left-out').textContent).toBe('Days not counted: 2 — the day an older summary was kept is not known.');
  });

  it('Arabic: the counts in Arabic digits, no Western digit on the card', async () => {
    localStorage.setItem('tec_locale', 'ar');
    days = () => json(200, { success: true, data: passing() });
    render(<LocaleProvider><PatternsCard /></LocaleProvider>);
    await screen.findByTestId('mirror-patterns');
    expect(screen.getByTestId('patterns-after').textContent).toBe('الأيام التي تلي حفظ خلاصة مباشرة: ٥. عملت خطوتك في ٤ منها.');
    expect(screen.getByTestId('mirror-patterns').textContent).not.toMatch(/[0-9]/);
  });
});

describe('Me — the switch', () => {
  it('reads its own route and the journey\'s consent — never the days read', async () => {
    render(<MePatterns />);
    const sw = await screen.findByRole('switch', { name: k.meTitle });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(calls.map((c) => c.url).sort()).toEqual(['/api/bff/life/consent', '/api/bff/life/patterns/settings']);
  });

  it('turning it on writes the consent (DISCOVERIES only), then reads again', async () => {
    render(<MePatterns />);
    const sw = await screen.findByRole('switch', { name: k.meTitle });
    settings = () => json(200, { success: true, data: { granted: true } });
    fireEvent.click(sw);
    await waitFor(() => expect(screen.getByRole('switch', { name: k.meTitle }).getAttribute('aria-checked')).toBe('true'));
    const put = calls.find((c) => c.method === 'PUT')!;
    expect(put.url).toBe('/api/bff/life/consent');
    expect(JSON.parse(put.body!)).toEqual({ consent: { DISCOVERIES: true } });
  });

  it('it says it is optional, and that it needs the journey when the journey is off', async () => {
    consent = () => json(200, { success: true, data: { consent: [{ category: 'JOURNEY', granted: false }] } });
    render(<MePatterns />);
    await screen.findByRole('switch', { name: k.meTitle });
    expect(screen.getByTestId('me-patterns').textContent).toContain(k.meDesc);
    expect(await screen.findByTestId('patterns-needs-journey')).toBeTruthy();
  });

  it('a read that fails → a retry, never a guessed switch', async () => {
    settings = () => json(500, {});
    render(<MePatterns />);
    await waitFor(() => expect(screen.getByTestId('me-patterns').getAttribute('role')).toBe('alert'));
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

describe('the words, in 12 languages', () => {
  const LOCS = LOCALES.map((l) => l.code);
  it('every language has its own words — none falls back to English', () => {
    expect([...PATTERNS_COPY_LOCALES].sort()).toEqual([...LOCS].sort());
    const en = JSON.stringify(patternsCopy('en'));
    for (const loc of LOCS.filter((l) => l !== 'en')) expect(JSON.stringify(patternsCopy(loc))).not.toBe(en);
  });

  it('each sentence carries exactly the placeholders its screen fills', () => {
    for (const loc of LOCS) {
      const c = patternsCopy(loc);
      for (const key of ['after', 'other'] as const) { expect(c[key], `${loc}.${key}`).toContain('{n}'); expect(c[key], `${loc}.${key}`).toContain('{d}'); }
      expect(c.period, loc).toContain('{a}'); expect(c.period, loc).toContain('{b}');
      expect(c.keptOn, loc).toContain('{d}'); expect(c.leftOut, loc).toContain('{n}'); expect(c.needsJourney, loc).toContain('{k}');
      for (const s of [c.notEnough, c.caution, c.review, c.preliminary, c.title]) expect(s, loc).not.toMatch(/\{\w\}/);
    }
  });

  it('no percentage and no number in «not enough», in any language', () => {
    for (const loc of LOCS) {
      const c = patternsCopy(loc);
      expect(JSON.stringify(c), loc).not.toContain('%');
      expect(c.notEnough, loc).not.toMatch(/[0-9٠-٩]/);
    }
  });

  it('English: it describes; it never judges, ranks or prescribes', () => {
    const all = JSON.stringify(patternsCopy('en')).toLowerCase();
    for (const w of ['better', 'worse', 'should', 'must', 'because', 'helps', 'improve', 'fail', 'only', 'more often']) expect(all).not.toContain(w);
  });
});
