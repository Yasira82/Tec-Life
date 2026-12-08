/**
 * The owner's step-days reading (admin only; docs/C2_PATTERNS_DESIGN.md §10, D5; Tec-core-backend: GET
 * /identity/life/admin/step-days-distribution). Counts only: a hidden count reads "fewer than 5"; nothing is shown to a
 * person who is not an admin or when the answer is not exactly the report; a deletion in progress (503) says so. The
 * D5 review point is stated as a fact — reached or not — and launches nothing. The words never judge anyone.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { LocaleProvider } from '@/lib/i18n';
import { StepDaysReading, parseStepDays } from '../app/app/components/StepDaysReading';
import { stepDaysCopy } from '@/lib/life/step-days-copy';

const s = stepDaysCopy('en');
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });
const report = (over: Record<string, unknown> = {}) => ({
  window_days: 30, people: 12, by_days: { '1-4': 7, '5-9': null, '10-19': null, '20-31': null }, at_least_10: null, ...over,
});
const stub = (status: number, data?: unknown, body?: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status < 300, status, json: async () => body ?? { success: true, data } }) as Response));
// The service's own refusal while a deletion is open (DistributionService.report).
const DELETION_OPEN = { error: 'DELETION_OPEN', message: 'A deletion is in progress — try again in a minute.' };
const settle = () => waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());

describe('the step-days reading', () => {
  // F1 (#158): `onAdminAnswer` is the SERVICE's answer, not what is drawn — AdminReadings asks the other two
  // readings on it. Once only; never on a refusal, another 5xx or a network failure.
  it.each([
    ['200 with a valid report', () => stub(200, report()), 1],
    ['200 with a body the parser refuses', () => stub(200, { window_days: 7 }), 1],
    ['503 DELETION_OPEN', () => stub(503, undefined, DELETION_OPEN), 1],
    ['403', () => stub(403, undefined, { error: 'FORBIDDEN' }), 0],
    ['401', () => stub(401, undefined, { error: 'UNAUTHORIZED' }), 0],
    ['500', () => stub(500, undefined, { error: 'X' }), 0],
    ['another 503', () => stub(503, undefined, { error: 'UNAVAILABLE' }), 0],
    ['a network failure', () => vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); })), 0],
  ])('onAdminAnswer on %s: told %i time(s)', async (_l, arrange, times) => {
    arrange();
    const onAdminAnswer = vi.fn();
    const { rerender } = render(<StepDaysReading onAdminAnswer={onAdminAnswer} />);
    await settle();
    await new Promise((r) => setTimeout(r, 30));
    rerender(<StepDaysReading onAdminAnswer={() => onAdminAnswer()} />);
    await new Promise((r) => setTimeout(r, 10));
    expect(onAdminAnswer).toHaveBeenCalledTimes(times);
  });

  it('asks the BFF, never the service', async () => {
    stub(200, report());
    render(<StepDaysReading />);
    await screen.findByText(s.title);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('/api/bff/life/admin/step-days-distribution', expect.anything());
  });

  it('shows the counts, and "fewer than 5" for a hidden one', async () => {
    stub(200, report());
    render(<StepDaysReading />);
    expect((await screen.findByTestId('step-days-people')).textContent).toBe(`${s.people}: 12`);
    expect(screen.getByTestId('step-days-band-1-4').textContent).toBe('Answered on 1–4 days: 7');
    expect(screen.getByTestId('step-days-band-5-9').textContent).toBe(`Answered on 5–9 days: ${s.fewer}`);
    expect(screen.getByTestId('step-days-band-20-31').textContent).toBe(`Answered on 20–31 days: ${s.fewer}`);
    expect(screen.getByTestId('step-days-at-least-10').textContent).toBe(`${s.atLeast10}: ${s.fewer}`);
  });

  it('the D5 review point: under 5 people with 10+ days → not reached', async () => {
    stub(200, report());
    render(<StepDaysReading />);
    const r = await screen.findByTestId('step-days-review');
    expect(r.getAttribute('data-reached')).toBe('false');
    expect(r.textContent).toBe(`${s.review} ${s.reviewNotYet}`);
  });

  it('the D5 review point: 5 people with 10+ days → reached, and it says nothing changes by itself', async () => {
    stub(200, report({ at_least_10: 5, by_days: { '1-4': 7, '5-9': null, '10-19': 5, '20-31': null } }));
    render(<StepDaysReading />);
    const r = await screen.findByTestId('step-days-review');
    expect(r.getAttribute('data-reached')).toBe('true');
    expect(r.textContent).toBe(`${s.review} ${s.reviewReached}`);
  });

  it('a deletion in progress (503 DELETION_OPEN) → one line that says so, and no count', async () => {
    stub(503, undefined, DELETION_OPEN);
    render(<StepDaysReading />);
    const card = await screen.findByTestId('step-days-reading');
    expect(card.getAttribute('data-state')).toBe('busy');
    expect(card.textContent).toContain(s.busy);
    expect(card.textContent).not.toMatch(/[0-9]/);
  });

  it.each([
    ['not an admin (403)', 403, undefined],
    ['another failure (500)', 500, undefined],
    ['the gateway unreachable (503, not DELETION_OPEN) — it reaches every person', 503, undefined],
    ['a report of another window', 200, report({ window_days: 7 })],
    ['a count that is not a count', 200, report({ people: '12' })],
    ['a negative count', 200, report({ at_least_10: -1 })],
    ['a band missing', 200, report({ by_days: { '1-4': 7, '5-9': null, '10-19': null } })],
    ['an extra field at the root', 200, { ...report(), personal_data: 'unexpected' }],
    ['an extra field inside by_days', 200, report({ by_days: { '1-4': 7, '5-9': null, '10-19': null, '20-31': null, user_ids: ['u1'] } })],
    ['no data', 200, undefined],
  ])('%s → nothing is shown', async (_n, status, data) => {
    stub(status, data);
    const { container } = render(<StepDaysReading />);
    await settle();
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });

  it('a network failure → nothing is shown', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const { container } = render(<StepDaysReading />);
    await settle();
    await new Promise((r) => setTimeout(r, 20));
    expect(container.innerHTML).toBe('');
  });

  it('Arabic: the Arabic words', async () => {
    localStorage.setItem('tec_locale', 'ar');
    stub(200, report());
    render(<LocaleProvider><StepDaysReading /></LocaleProvider>);
    expect(await screen.findByText(stepDaysCopy('ar').title)).toBeTruthy();
    expect(screen.getByTestId('step-days-band-1-4').textContent).toBe('أجابوا في ١–٤ من الأيام: ٧')
    expect(screen.getByTestId('step-days-review').textContent).toContain('(D5)');   // a code keeps its digits
    expect(screen.getByTestId('step-days-review').textContent).toContain('٣٠');
  });
});

describe('parseStepDays', () => {
  it('accepts exactly the report, nulls included', () => {
    expect(parseStepDays(report())).toEqual(report());
    expect(parseStepDays(report({ people: null, at_least_10: 0 }))).not.toBeNull();
  });
  it('refuses a fractional count', () => expect(parseStepDays(report({ people: 1.5 }))).toBeNull());
  it('refuses anything that is not an object', () => {
    for (const v of [null, undefined, 30, 'x', [report()]]) expect(parseStepDays(v)).toBeNull();
    expect(parseStepDays(report({ by_days: [7, null, null, null] }))).toBeNull();
  });

  // Owner review of #153: the contract's keys exactly — at the root and in by_days.
  it('refuses an extra key at the root', () => {
    expect(parseStepDays({ ...report(), personal_data: 'unexpected' })).toBeNull();
    expect(parseStepDays({ ...report(), user_ids: [] })).toBeNull();
  });
  it('refuses a missing key at the root', () => {
    for (const k of ['window_days', 'people', 'by_days', 'at_least_10']) {
      const r: Record<string, unknown> = report(); delete r[k];
      expect(parseStepDays(r), k).toBeNull();
    }
  });
  it('refuses an extra key inside by_days', () => {
    expect(parseStepDays(report({ by_days: { '1-4': 7, '5-9': null, '10-19': null, '20-31': null, user_ids: ['u1'] } }))).toBeNull();
    expect(parseStepDays(report({ by_days: { '1-4': 7, '5-9': null, '10-19': null, '20-31': null, '32+': 1 } }))).toBeNull();
  });
  it('refuses a missing key inside by_days, even when another stands in for it', () => {
    expect(parseStepDays(report({ by_days: { '1-4': 7, '5-9': null, '10-19': null } }))).toBeNull();
    expect(parseStepDays(report({ by_days: { '1-4': 7, '5-9': null, '10-19': null, '20-30': null } }))).toBeNull();
  });
});

describe('the words', () => {
  it('only counts — they never judge, rank or prescribe anyone', () => {
    for (const loc of ['en', 'ar'] as const) {
      const c = stepDaysCopy(loc);
      expect(c.band, loc).toContain('{r}');
      expect(JSON.stringify(c), loc).not.toContain('%');
    }
    const en = JSON.stringify(stepDaysCopy('en')).toLowerCase();
    for (const w of ['better', 'worse', 'best', 'good', 'bad', 'active', 'engaged', 'should', 'must', 'fail', 'launch']) expect(en).not.toContain(w);
  });
  it('every other language reads English', () => expect(stepDaysCopy('fr')).toBe(stepDaysCopy('en')));
});
