/**
 * C1-advanced on the screens (docs/C1_ADVANCED_DESIGN.md §4, §5, §7 «Components»). Today: the card with the goal, the
 * date of the last logged step, «How do we know this?», and «Open My goals». My goals: that goal's one state, the date
 * in the label. §5: a last-progress read that fails, is out of step with the goals, or has a duplicate id → no goal
 * rule on Today and NO state on any goal in My goals (never a lower one), while the journey rules still show.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import React from 'react';
import { LocaleProvider } from '@/lib/i18n';
import { TodayView } from '../app/app/redesign/today/TodayView';
import { GoalsView } from '../app/app/redesign/goals/GoalsView';
import { frictionCopy } from '@/lib/life/friction-copy';
import { localDayKey, shiftDay } from '@/lib/life/step-week';

const k = frictionCopy('en');
const TODAY = localDayKey();
const ago = (n: number) => shiftDay(TODAY, -n);
const iso = (day: string) => new Date(`${day}T10:00:00`).toISOString();
const fmt = (d: string) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w)\}/g, (_, x: string) => v[x] ?? '');
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const fail = () => ({ ok: false, status: 502, json: async () => ({ error: 'down' }) } as Response);

const STUCK = { id: 'e1', problem: 'p', understanding: 'u', step: 'Walk ten minutes', step_outcome: null, created_at: iso(ago(5)),
  days: [{ day: ago(2), answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }] };
const G = (id: string, o: object = {}) => ({ id, title: `Goal ${id}`, description: '- [x] started', status: 'ACTIVE', target_date: null,
  target_amount: null, progress: 3, created_at: iso(ago(60)), updated_at: iso(ago(30)), ...o });

let journey: () => Response; let goalList: object[];
let lastProgress: () => Response;
let calls: { url: string; method: string }[];
const rowsFor = (m: Record<string, string | null>) => ok({ goals: Object.entries(m).map(([goal_id, last_step_at]) => ({ goal_id, last_step_at })) });

beforeEach(() => {
  calls = [];
  journey = () => ok({ keeping: true, entries: [] });
  goalList = [G('a')];
  lastProgress = () => rowsFor({ a: iso(ago(20)) });
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET';
    calls.push({ url, method });
    if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => ({ authenticated: true, user: { piUsername: 'sara' } }) } as Response;
    if (url === '/api/bff/life/journey') return journey();
    if (url === '/api/bff/life/goals') return ok({ goals: goalList });
    if (url === '/api/bff/life/goals/last-progress') return lastProgress();
    if (url === '/api/bff/life/conversations') return ok({ keeping: false, configured: true, conversations: [] });
    if (url === '/api/bff/life/trajectory') return ok({ projectable: false, goals: [] });
    if (url === '/api/bff/life/goals/insights') return ok({ pro: false });
    return ok({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const today = (o: Partial<React.ComponentProps<typeof TodayView>> = {}) =>
  render(<TodayView onTalk={vi.fn()} onContinue={vi.fn()} onGoals={vi.fn()} onMenu={vi.fn()} onJourney={vi.fn()} {...o} />);
/** Wait until Today has read everything the friction point depends on. */
const settled = () => waitFor(() => expect(calls.some((c) => c.url === '/api/bff/life/goals/last-progress')).toBe(true));

describe('Today — progress stopped', () => {
  it('the card: the goal, the day of the last step and how many days; «Open My goals» goes to My goals', async () => {
    const onGoals = vi.fn();
    today({ onGoals });
    const card = await screen.findByTestId('today-friction');
    const note = within(card).getByTestId('today-friction-note');
    expect(note.getAttribute('data-method')).toBe('progress_stopped');
    expect(card.textContent).toContain('Goal a');
    expect(card.textContent).toContain(fill(k.state.progress_stopped, { d: fmt(ago(20)), n: '20' }));
    fireEvent.click(within(card).getByRole('button', { name: k.action.openGoals }));
    expect(onGoals).toHaveBeenCalledOnce();
    // No coach action, no «not now» (§4).
    expect(within(card).queryByRole('button', { name: k.action.withCoach })).toBeNull();
  });

  it('«How do we know this?»: the rule with the days, the last step logged, when it is checked again — the source opens My goals', async () => {
    const onGoals = vi.fn();
    today({ onGoals });
    fireEvent.click(await screen.findByTestId('today-friction-note-how'));
    const rec = screen.getByTestId('today-friction-note-records');
    expect(rec.textContent).toContain(fill(k.method.progress_stopped, { n: '20' }));
    expect(screen.getByTestId('today-friction-note-source').textContent).toBe(fill(k.src.lastStep, { d: fmt(ago(20)) }));
    expect(rec.textContent).toContain(k.review.progress_stopped);
    fireEvent.click(screen.getByTestId('today-friction-note-open-source'));
    expect(onGoals).toHaveBeenCalledOnce();
  });

  it('13 days → no point; the goal has nothing else to say', async () => {
    lastProgress = () => rowsFor({ a: iso(ago(13)) });
    today();
    await screen.findByText('Goal a');
    await settled();
    expect(screen.queryByTestId('today-friction')).toBeNull();
  });

  it('a stuck step still comes first', async () => {
    journey = () => ok({ keeping: true, entries: [STUCK] });
    today();
    expect((await screen.findByTestId('today-friction-note')).getAttribute('data-method')).toBe('not_yet_3_in_a_row');
  });

  it.each([
    ['the read failed', () => fail()],
    ['the wrong shape', () => ok({ rows: [] })],
    ['a goal only in GET /goals (created between the reads)', () => rowsFor({})],
    ['a goal only in last-progress (deleted between the reads)', () => rowsFor({ a: null, gone: null })],
    ['a duplicate row', () => ok({ goals: [{ goal_id: 'a', last_step_at: null }, { goal_id: 'a', last_step_at: null }] })],
  ])('§5 — %s → no goal rule (not even the lower one); the journey rule still shows', async (_n, lp) => {
    goalList = [G('a', { description: null })];                 // would be no_steps if it were evaluated
    lastProgress = lp;
    today();
    await screen.findByText('Goal a');
    await settled();
    expect(screen.queryByTestId('today-friction')).toBeNull();
    cleanup();
    journey = () => ok({ keeping: true, entries: [STUCK] });
    today();
    expect((await screen.findByTestId('today-friction-note')).getAttribute('data-method')).toBe('not_yet_3_in_a_row');
  });

  it('a duplicate id in GET /goals itself → no goal rule', async () => {
    goalList = [G('a', { description: null }), G('a', { description: null })];
    lastProgress = () => rowsFor({ a: null });
    today();
    await settled();
    await waitFor(() => expect(screen.getAllByText('Goal a').length).toBeGreaterThan(0));
    expect(screen.queryByTestId('today-friction')).toBeNull();
  });

  it('reads only: nothing is written, and last-progress is read once', async () => {
    today();
    await screen.findByTestId('today-friction');
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
    expect(calls.filter((c) => c.url === '/api/bff/life/goals/last-progress')).toHaveLength(1);
  });
});

describe('My goals — the goal\'s one state', () => {
  it('the priority goal: the label names the day; the state in full; no «Write the first step»', async () => {
    goalList = [G('a', { description: null })];                  // its lower rule would be no_steps
    render(<GoalsView isPro={false} />);
    const f = await screen.findByTestId('goal-priority-friction');
    expect(f.getAttribute('data-method')).toBe('progress_stopped');
    expect(f.textContent).toContain(fill(k.badge.progress_stopped, { d: fmt(ago(20)) }));
    expect(f.textContent).toContain(fill(k.state.progress_stopped, { d: fmt(ago(20)), n: '20' }));
    expect(within(f).queryByRole('button', { name: k.action.firstStep })).toBeNull();
  });

  it('other goals: the short label with the date where it holds; none where it does not', async () => {
    goalList = [G('p', { target_amount: 10, progress: 5 }), G('b'), G('c'), G('r', { target_amount: 10, progress: 10 })];
    lastProgress = () => rowsFor({ p: iso(ago(1)), b: iso(ago(15)), c: iso(ago(5)), r: iso(ago(40)) });
    render(<GoalsView isPro={false} />);
    expect((await screen.findByTestId('goal-row-friction-b')).textContent).toBe(fill(k.badge.progress_stopped, { d: fmt(ago(15)) }));
    expect(screen.queryByTestId('goal-row-friction-c')).toBeNull();
    expect(screen.queryByTestId('goal-row-friction-r')).toBeNull();          // π target reached
  });

  it('§5 — out of step (a duplicate row): NO state on ANY goal, not even a lower one', async () => {
    goalList = [G('p', { description: null }), G('b', { description: '- [ ] one' })];
    lastProgress = () => ok({ goals: [{ goal_id: 'p', last_step_at: null }, { goal_id: 'b', last_step_at: null }, { goal_id: 'b', last_step_at: null }] });
    render(<GoalsView isPro={false} />);
    await screen.findByText('Goal b');
    await settled();
    await new Promise((r) => setTimeout(r, 50));                   // let the read's answer reach the screen
    expect(screen.queryByTestId('goal-priority-friction')).toBeNull();
    expect(screen.queryByTestId('goal-row-friction-b')).toBeNull();
  });

  it('§5 — one goal unreadable (its last_step_at, or a target of 0): that goal shows no state; the other keeps its own', async () => {
    goalList = [G('p', { description: null }), G('b', { description: '- [ ] one', target_amount: 0 }), G('c', { description: null })];
    lastProgress = () => rowsFor({ p: 'not a date', b: null, c: null });
    render(<GoalsView isPro={false} />);
    expect((await screen.findByTestId('goal-row-friction-c')).textContent).toBe(k.badge.no_steps);
    expect(screen.queryByTestId('goal-priority-friction')).toBeNull();
    expect(screen.queryByTestId('goal-row-friction-b')).toBeNull();
  });

  it('logging progress reads last-progress again with the goals — and the state goes once the step is logged', async () => {
    goalList = [G('a', { target_amount: 10, progress: 3 })];
    render(<GoalsView isPro={false} />);
    await screen.findByTestId('goal-priority-friction');
    expect(calls.filter((c) => c.url === '/api/bff/life/goals/last-progress')).toHaveLength(1);
    lastProgress = () => rowsFor({ a: iso(ago(0)) });                  // the server now has today's step
    goalList = [G('a', { target_amount: 10, progress: 5 })];
    const box = within(screen.getByTestId('goal-priority'));
    fireEvent.change(box.getByRole('textbox'), { target: { value: '2' } });
    fireEvent.click(box.getByRole('button', { name: 'Log' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/bff/life/goals/a/progress' && c.method === 'POST')).toBe(true));
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/bff/life/goals/last-progress')).toHaveLength(2));
    await waitFor(() => expect(screen.queryByTestId('goal-priority-friction')).toBeNull());
  });
});

describe('Arabic', () => {
  it('the state in Arabic, the date and the days in Arabic digits', async () => {
    localStorage.setItem('tec_locale', 'ar');
    render(<LocaleProvider><TodayView onTalk={vi.fn()} onContinue={vi.fn()} onGoals={vi.fn()} onMenu={vi.fn()} onJourney={vi.fn()} /></LocaleProvider>);
    const card = await screen.findByTestId('today-friction');
    expect(card.textContent).toContain('آخر تقدّم سُجّل في هذا الهدف كان يوم');
    expect(card.textContent).toContain('٢٠ يومًا');
    expect(card.textContent).not.toMatch(/[0-9]/);
  });
});
