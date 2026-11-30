/**
 * C1 — Life Friction on the screens (plan §4 C1; approved Mockup 2): Today shows at most one point, between the
 * step and the closest goal, only when its reads succeeded; «How do we know this?» opens the rule, the dates and
 * when it is checked again; a new answer to the step checks it again at once; My goals shows one state per goal
 * and NO label where there is none («on track» is not said — C-47 §10 E1). Reads only.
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
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const fail = () => ({ ok: false, status: 502, json: async () => ({ error: 'down' }) } as Response);

const STUCK = { id: 'e1', problem: 'p', understanding: 'u', step: 'Walk ten minutes', step_outcome: null, created_at: iso(ago(5)),
  days: [{ day: ago(2), answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }] };
const G = (id: string, description: string | null, extra: object = {}) => ({ id, title: `Goal ${id}`, description, status: 'ACTIVE',
  target_date: null, target_amount: null, progress: 0, created_at: iso(ago(20)), updated_at: iso(ago(2)), ...extra });

let journey: () => Response; let goals: () => Response;
// C1-advanced: GET /goals/last-progress. By default it answers in step with whatever /goals answers, every goal with
// no logged step (null) unless `lastStep` names a day; a test can replace it outright.
let lastStep: Record<string, string | null>; let lastProgress: (() => Promise<Response>) | null;
let calls: { url: string; method: string }[];
beforeEach(() => {
  calls = []; lastStep = {}; lastProgress = null;
  journey = () => ok({ keeping: true, entries: [STUCK] });
  goals = () => ok({ goals: [G('a', null)] });
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET';
    calls.push({ url, method });
    if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => ({ authenticated: true, user: { piUsername: 'sara' } }) } as Response;
    if (url === '/api/bff/life/journey') return journey();
    if (url === '/api/bff/life/goals') return goals();
    if (url === '/api/bff/life/goals/last-progress') {
      if (lastProgress) return lastProgress();
      const list = ((await goals().json()) as { data?: { goals?: { id: string }[] } }).data?.goals ?? [];
      return ok({ goals: list.map((g) => ({ goal_id: g.id, last_step_at: lastStep[g.id] ?? null })) });
    }
    if (url === '/api/bff/life/conversations') return ok({ keeping: false, configured: true, conversations: [] });
    if (url === '/api/bff/life/journey/e1/today' && method === 'PUT') return ok({});
    if (url === '/api/bff/life/trajectory') return ok({ projectable: false, goals: [] });
    if (url === '/api/bff/life/goals/insights') return ok({ pro: false });
    return ok({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const today = (o: Partial<React.ComponentProps<typeof TodayView>> = {}) =>
  render(<TodayView onTalk={vi.fn()} onContinue={vi.fn()} onGoals={vi.fn()} onMenu={vi.fn()} onJourney={vi.fn()} {...o} />);

describe('Today — at most one point', () => {
  it('the step stuck on «not yet» comes first; its action opens the coach; nothing else is shown', async () => {
    const onTalk = vi.fn();
    today({ onTalk });
    const card = await screen.findByTestId('today-friction');
    expect(within(card).getByText(k.title)).toBeTruthy();
    expect(card.getAttribute('data-testid')).toBe('today-friction');
    expect(within(card).getByTestId('today-friction-note').getAttribute('data-method')).toBe('not_yet_3_in_a_row');
    expect(card.textContent).toContain(k.state.not_yet_3_in_a_row);
    expect(card.textContent).toContain(k.hint.not_yet_3_in_a_row!);
    expect(screen.getAllByTestId('today-friction')).toHaveLength(1);
    fireEvent.click(within(card).getByRole('button', { name: k.action.withCoach }));
    expect(onTalk).toHaveBeenCalledOnce();
  });

  it('«How do we know this?» opens the rule, the three dates and when it is checked again', async () => {
    today();
    const how = await screen.findByTestId('today-friction-note-how');
    expect(how.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('today-friction-note-records')).toBeNull();
    fireEvent.click(how);
    const rec = screen.getByTestId('today-friction-note-records');
    expect(rec.textContent).toContain('«not yet»');
    expect(rec.textContent).toContain(k.review.not_yet_3_in_a_row);
    const fmt = (d: string) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
    for (const d of [ago(0), ago(1), ago(2)]) expect(rec.textContent).toContain(fmt(d));
  });

  it('answering the step today checks it again at once: «done» → the point goes (the next one shows)', async () => {
    today();
    await screen.findByTestId('today-friction');
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(screen.getByTestId('today-friction-note').getAttribute('data-method')).toBe('no_steps'));
  });

  it('a goal point: the goal’s name, and «Write the first step» goes to My goals', async () => {
    const onGoals = vi.fn();
    journey = () => ok({ keeping: true, entries: [] });
    today({ onGoals });
    const card = await screen.findByTestId('today-friction');
    expect(card.textContent).toContain('Goal a');
    fireEvent.click(within(card).getByRole('button', { name: k.action.firstStep }));
    expect(onGoals).toHaveBeenCalledOnce();
  });

  it('no data → no point; a part that could not be read → no point (never a wrong one)', async () => {
    journey = () => ok({ keeping: true, entries: [] });
    goals = () => ok({ goals: [G('a', '- [x] done')] });
    today();
    await screen.findByText('Goal a');
    expect(screen.queryByTestId('today-friction')).toBeNull();
    cleanup();
    goals = fail;
    journey = () => ok({ keeping: true, entries: [STUCK] });
    today();
    await screen.findByText('Walk ten minutes');
    await waitFor(() => expect(calls.some((c) => c.url === '/api/bff/life/goals')).toBe(true));
    expect(screen.queryByTestId('today-friction')).toBeNull();
  });

  it('JOURNEY off → no step or measure point', async () => {
    journey = () => ok({ keeping: false, entries: [STUCK] });
    goals = () => ok({ goals: [G('a', '- [x] done')] });
    today();
    await screen.findByText('Goal a');
    expect(screen.queryByTestId('today-friction')).toBeNull();
  });

  it('reads only: nothing is written by the friction point, and the goals are read once', async () => {
    today();
    await screen.findByTestId('today-friction');
    expect(calls.filter((c) => c.method !== 'GET')).toEqual([]);
    expect(calls.filter((c) => c.url === '/api/bff/life/goals')).toHaveLength(1);
  });
});

describe('My goals — one state per goal', () => {
  it('the priority goal shows its state in full, and «Write the first step» opens it to edit', async () => {
    goals = () => ok({ goals: [G('a', null)] });
    render(<GoalsView isPro={false} />);
    const f = await screen.findByTestId('goal-priority-friction');
    expect(f.textContent).toContain(k.badge.no_steps);
    expect(f.textContent).toContain(k.state.no_steps);
    fireEvent.click(within(f).getByRole('button', { name: k.action.firstStep }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('other goals: a short label where there is a state, and NO label where there is none', async () => {
    goals = () => ok({ goals: [
      G('p', null, { target_amount: 10, progress: 5 }),
      G('b', 'x\n- [ ] one\n- [ ] two'),
      G('c', '- [x] one'),
    ] });
    render(<GoalsView isPro={false} />);
    expect((await screen.findByTestId('goal-row-friction-b')).textContent).toBe(k.badge.steps_none_ticked);
    expect(screen.queryByTestId('goal-row-friction-c')).toBeNull();
    expect(screen.getByTestId('goal-row-c').textContent).not.toMatch(/on track|good|fine/i);
  });
});

describe('«How do we know this?» shows the record and opens its source (owner review of #144)', () => {
  const fmt = (d: string) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  const open = async () => { fireEvent.click(await screen.findByTestId('today-friction-note-how')); return screen.getByTestId('today-friction-note-records'); };

  it('the stuck step: its three answers, each dated — and the source opens My journey (its own target, not the menu)', async () => {
    const onJourney = vi.fn(); const onMenu = vi.fn();
    today({ onJourney, onMenu });
    const rec = await open();
    const items = within(screen.getByTestId('today-friction-note-source')).getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual([ago(0), ago(1), ago(2)].map((d) => `${fmt(d)} — «not yet»`));
    fireEvent.click(within(rec).getByTestId('today-friction-note-open-source'));
    expect(onJourney).toHaveBeenCalledOnce();
    expect(onMenu).not.toHaveBeenCalled();
    expect(screen.getByTestId('today-friction-note-open-source').textContent).toBe(k.src.openJourney);
  });

  it('a measure: its label, the value before the step and its date — and the source opens My journey', async () => {
    const onJourney = vi.fn();
    journey = () => ok({ keeping: true, entries: [{ id: 'm', problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: iso(ago(3)),
      measure_kind: 'NUMBER', measure_label: 'Cups of coffee', baseline_value: 6, baseline_at: iso(ago(3)), followup_status: null }] });
    today({ onJourney });
    await open();
    expect(screen.getByTestId('today-friction-note-source').textContent).toBe(`«Cups of coffee»: 6 before the step, recorded on ${fmt(ago(3))}. No number after it yet.`);
    fireEvent.click(screen.getByTestId('today-friction-note-open-source'));
    expect(onJourney).toHaveBeenCalledOnce();
  });

  it('a goal rule: the step lines as written, the date labelled «last change to the goal» — and the source opens My goals', async () => {
    const onGoals = vi.fn();
    journey = () => ok({ keeping: true, entries: [] });
    goals = () => ok({ goals: [G('a', '- [ ] Call the bank\n- [ ] Open a note')] });
    today({ onGoals });
    await open();
    const src = screen.getByTestId('today-friction-note-source');
    expect(within(src).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['☐ Call the bank', '☐ Open a note']);
    expect(screen.getByTestId('today-friction-note-source-last-change').textContent).toBe(`Last change to the goal: ${fmt(ago(2))} — not when this began.`);
    fireEvent.click(screen.getByTestId('today-friction-note-open-source'));
    expect(onGoals).toHaveBeenCalledOnce();
    expect(screen.getByTestId('today-friction-note-open-source').textContent).toBe(k.src.openGoal);
  });

  it.each([['no steps', null], ['steps none ticked', '- [ ] one']])(
    'My goals (%s): the record is shown, but no «Open the goal» — the goal is this card (owner, on the phone)', async (_n, desc) => {
      goals = () => ok({ goals: [G('a', desc)] });
      render(<GoalsView isPro={false} />);
      fireEvent.click(await screen.findByTestId('goal-friction-note-how'));
      expect(screen.getByTestId('goal-friction-note-source-last-change').textContent).toContain('Last change to the goal');
      expect(screen.queryByTestId('goal-friction-note-open-source')).toBeNull();
      // Every button left in the card does something different: no two share a name.
      const names = within(screen.getByTestId('goal-priority')).getAllByRole('button').map((b) => b.textContent?.trim());
      expect(new Set(names).size).toBe(names.length);
      expect(names).not.toContain(k.src.openGoal);
    });

  it('unreadable step answers never break Today: the screen renders, and no point is made from them', async () => {
    journey = () => ok({ keeping: true, entries: [{ ...STUCK, days: [{ day: 'x', answer: 'NOT_YET' }, null, { day: '2026-13-40', answer: 'NOT_YET' },
      { day: '9999-99-99', answer: 'NOT_YET' }, { day: ago(0), answer: 'WHAT' }] }] });
    goals = () => ok({ goals: [G('a', '- [x] done')] });
    today();
    expect(await screen.findByText('Walk ten minutes')).toBeTruthy();
    await screen.findByText('Goal a');
    expect(screen.queryByTestId('today-friction')).toBeNull();
  });
});

describe('Arabic', () => {
  it('the point in Arabic, with Arabic digits', async () => {
    localStorage.setItem('tec_locale', 'ar');
    journey = () => ok({ keeping: true, entries: [] });
    goals = () => ok({ goals: [G('a', '- [ ] واحد\n- [ ] اثنين\n- [ ] ثلاثة')] });
    render(<LocaleProvider><TodayView onTalk={vi.fn()} onContinue={vi.fn()} onGoals={vi.fn()} onMenu={vi.fn()} onJourney={vi.fn()} /></LocaleProvider>);
    const card = await screen.findByTestId('today-friction');
    expect(card.textContent).toContain('أين توقفت الرحلة؟');
    expect(card.textContent).toContain('٣ خطوات، ولم تُعلَّم أي منها بعد.');
  });
});
