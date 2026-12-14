/**
 * The owner's three readings, folded in one section (owner review of 3 Dec 2026). The service decides who sees
 * them (403 to anyone not an admin); the section draws nothing — not even its heading — until one reading is
 * available (rendered, inside the still-closed fold); the 503 «deletion open» counts as on screen (only an admin
 * gets it), any other 503 does not. Closed by default; the button's aria-expanded and the region's `hidden` move
 * together.
 *
 * F1 (Tec-Life #155 rev. 5 §7.3): since the redesign reached everyone, every person who opens Me sent three admin
 * requests and got three 403s. Now ONE reading asks first — step-days, the one whose «deletion open» answer is also
 * admin-only — and the other two are mounted only after it says it is available. That first answer is a gate on
 * the number of requests, not a permission: each of the other two routes is still refused by the service on its
 * own. No automatic retry: the next opening of Me (a new mount) asks again, once.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { AdminReadings } from '../app/app/redesign/me/AdminReadings';
import { OutcomesReading } from '../app/app/components/OutcomesReading';
import { meCopy } from '@/lib/life/me-copy';
import { sessionCopy } from '@/lib/life/session-copy';

const m = meCopy('en');
type Answer = { status: number; body: unknown };
const res = ({ status, body }: Answer) => ({ ok: status < 300, status, json: async () => body }) as Response;
const DENY: Answer = { status: 403, body: { error: 'FORBIDDEN' } };
const outcomes = { people: 6, entries: 9, came_back_after_a_week: null,
  steps: { chosen: null, answered: null, done: null, partly: null, not_yet: null },
  daily: { steps_followed: null, done: null, partly: null, not_yet: null },
  measures: { before_and_after: null, moved: null, unchanged: null, unknown_or_not_counted: null },
  feelings: { both_picked: null, heavy_to_light: null, light_to_heavy: null, same_side: null } };

function stub(answers: Record<'session-counts' | 'outcomes' | 'step-days-distribution', Answer>) {
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL) => {
    const key = String(u).replace('/api/bff/life/admin/', '') as keyof typeof answers;
    return res(answers[key] ?? DENY);
  }));
}
const session = { weeks: [], total: {}, stage1: { m1: null, m6_clearer: null, m6_no: null, result: 'not_enough' } };
const stepDays = { window_days: 30, people: 12, by_days: { '1-4': 7, '5-9': null, '10-19': null, '20-31': null }, at_least_10: null };
const OK = (data: unknown): Answer => ({ status: 200, body: { success: true, data } });
const ADMIN = { 'session-counts': OK(session), outcomes: OK(outcomes), 'step-days-distribution': OK(stepDays) } as const;
const adminCalls = () => vi.mocked(fetch).mock.calls.filter(([u]) => String(u).startsWith('/api/bff/life/admin/'));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('AdminReadings', () => {
  it('not an admin (the first reading is refused): ONE request, no heading, no space', async () => {
    stub({ 'session-counts': DENY, outcomes: DENY, 'step-days-distribution': DENY });
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(adminCalls().map(([u]) => String(u))).toEqual(['/api/bff/life/admin/step-days-distribution']);
    expect((screen.getByTestId('admin-readings') as HTMLElement).hidden).toBe(true);
    expect(screen.queryByTestId('admin-readings-toggle')).toBeNull();
    expect(screen.queryByText(m.adminReadings)).toBeNull();
  });

  it('an admin (the first reading answers 200): the other two are asked, and all three readings are there', async () => {
    stub(ADMIN);
    render(<AdminReadings />);
    await screen.findByTestId('admin-readings-toggle');
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
    const region = screen.getByTestId('admin-readings-region') as HTMLElement;
    await waitFor(() => expect(region.textContent).toContain('Does Life help'));            // outcomes
    expect(region.textContent).toContain(sessionCopy('en').readingTitle);                     // session counts
    expect(screen.getByTestId('step-days-reading')).toBeTruthy();                            // step days
    // The page order is unchanged: session, outcomes, step days.
    const t = region.textContent ?? '';
    expect(t.indexOf(sessionCopy('en').readingTitle)).toBeLessThan(t.indexOf('Does Life help'));
  });

  it('the first answer is a gate on requests, not a permission: an admin route refused on its own shows nothing', async () => {
    stub({ 'session-counts': DENY, outcomes: DENY, 'step-days-distribution': OK(stepDays) });
    render(<AdminReadings />);
    await screen.findByTestId('admin-readings-toggle');
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
    await new Promise((r) => setTimeout(r, 30));
    const region = screen.getByTestId('admin-readings-region') as HTMLElement;
    expect(region.textContent).not.toContain('Does Life help');
    expect(region.textContent).not.toContain(sessionCopy('en').readingTitle);
  });

  it('the first reading answers 5xx: nothing admin is shown, and the other two are not asked (the trade-off)', async () => {
    stub({ 'session-counts': OK(session), outcomes: OK(outcomes), 'step-days-distribution': { status: 500, body: { error: 'X' } } });
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(adminCalls()).toHaveLength(1);
    expect(screen.queryByTestId('admin-readings-toggle')).toBeNull();
    expect((screen.getByTestId('admin-readings') as HTMLElement).hidden).toBe(true);
  });

  // Reviewer, #158: step-days answering 200 with a body its strict parser refuses used to say nothing — so an
  // admin's other two readings were never asked. The gate is now the service's ANSWER (200, or the admin-only
  // DELETION_OPEN), not whether that answer could be drawn. What is SHOWN still needs each reading's own valid
  // answer: a 200 alone draws nothing and does not even draw the heading.
  it('step-days answers 200 with a body that does not parse: the other two are still asked, and shown on their own answers; step days draws nothing', async () => {
    stub({ 'session-counts': OK(session), outcomes: OK(outcomes), 'step-days-distribution': OK({ window_days: 7 }) });
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
    const region = screen.getByTestId('admin-readings-region') as HTMLElement;
    await waitFor(() => expect(region.textContent).toContain('Does Life help'));
    expect(region.textContent).toContain(sessionCopy('en').readingTitle);
    expect(screen.queryByTestId('step-days-reading')).toBeNull();
    expect(screen.getByTestId('admin-readings-toggle')).toBeTruthy();
  });

  it('step-days answers 200 with a bad body and the other two are refused: nothing is drawn, not even the heading', async () => {
    stub({ 'session-counts': DENY, outcomes: DENY, 'step-days-distribution': OK({ nonsense: true }) });
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('admin-readings-toggle')).toBeNull();
    expect((screen.getByTestId('admin-readings') as HTMLElement).hidden).toBe(true);
  });

  it('the network fails on the first reading: nothing admin is shown, one request', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL) => {
      if (String(u).endsWith('step-days-distribution')) throw new TypeError('Failed to fetch');
      return res(OK(outcomes));
    }));
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(adminCalls()).toHaveLength(1);
    expect(screen.queryByTestId('admin-readings-toggle')).toBeNull();
  });

  it('no repeated requests: a re-render asks nothing; opening Me again (a new mount) asks once more, and only once', async () => {
    stub({ 'session-counts': DENY, outcomes: DENY, 'step-days-distribution': DENY });
    const { rerender, unmount } = render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(1));
    rerender(<AdminReadings />);
    rerender(<AdminReadings />);
    await new Promise((r) => setTimeout(r, 30));
    expect(adminCalls()).toHaveLength(1);
    unmount();
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 30));
    expect(adminCalls()).toHaveLength(2);
  });

  it('an admin: the heading, closed; tapping opens it, and aria-expanded follows', async () => {
    stub(ADMIN);
    render(<AdminReadings />);
    const toggle = await screen.findByTestId('admin-readings-toggle');
    const region = screen.getByTestId('admin-readings-region') as HTMLElement;
    expect((screen.getByTestId('admin-readings') as HTMLElement).hidden).toBe(false);
    expect(toggle.textContent).toContain(m.adminReadings);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(region.hidden).toBe(true);
    expect(region.textContent).toContain('Does Life help');   // available: rendered, though not visible yet
    expect(toggle.getAttribute('aria-controls')).toBe(region.id);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(region.hidden).toBe(false);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(region.hidden).toBe(true);
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
  });

  it('503 DELETION_OPEN counts as shown (only an admin gets it), and the other two are asked as before', async () => {
    stub({ 'session-counts': DENY, outcomes: DENY, 'step-days-distribution': { status: 503, body: { error: 'DELETION_OPEN' } } });
    render(<AdminReadings />);
    expect(await screen.findByTestId('admin-readings-toggle')).toBeTruthy();
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
  });

  it('any other 503 shows nothing, after one request', async () => {
    const down: Answer = { status: 503, body: { error: 'UNAVAILABLE' } };
    stub({ 'session-counts': down, outcomes: down, 'step-days-distribution': down });
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('admin-readings-toggle')).toBeNull();
    expect((screen.getByTestId('admin-readings') as HTMLElement).hidden).toBe(true);
  });

  it('onAvailable is told once, after the reading has rendered — not again on a re-render, and while the fold is still closed', async () => {
    stub({ 'session-counts': DENY, outcomes: { status: 200, body: { success: true, data: outcomes } }, 'step-days-distribution': DENY });
    const onAvailable = vi.fn();
    const { rerender } = render(<OutcomesReading onAvailable={onAvailable} />);
    await waitFor(() => expect(onAvailable).toHaveBeenCalledOnce());
    expect(screen.getByText(/6/)).toBeTruthy();
    rerender(<OutcomesReading onAvailable={onAvailable} />);
    rerender(<OutcomesReading onAvailable={() => onAvailable()} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(onAvailable).toHaveBeenCalledOnce();
  });
});
