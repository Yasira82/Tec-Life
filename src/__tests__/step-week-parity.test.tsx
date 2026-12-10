/**
 * The old design's step card (StepToday) said two things the redesign did not carry (transition review,
 * docs/OLD_DESIGN_REMOVAL_REVIEW.md §3): the week compared with the week before («More than the week before (2).»),
 * and each of the last seven days to a screen reader. The seven days themselves did move — to Lens › Week, as bars
 * — but the bars are hidden from assistive technology. Before the old design goes, both come across:
 *   · Today's step card says the trend after the week, in the same words as the old card (stepCopy, 12 languages);
 *   · Lens's seven bars are one image with a label that names every day and its answer.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { TodayView } from '../app/app/redesign/today/TodayView';
import { MirrorView } from '../app/app/redesign/mirror/MirrorView';
import { stepCopy } from '@/lib/life/step-copy';
import { mirrorCopy } from '@/lib/life/mirror-copy';
import { localDayKey, shiftDay } from '@/lib/life/step-week';
import { LocaleProvider } from '@/lib/i18n';

const c = stepCopy('en');
const m = mirrorCopy('en');
const TODAY = localDayKey();
const ago = (n: number) => shiftDay(TODAY, -n);
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const entry = (days: { day: string; answer: string }[]) => ({
  id: 'e1', problem: 'p', understanding: 'u', step: 'Set 1π aside the day it arrives', step_outcome: null,
  created_at: new Date(`${ago(1)}T12:00:00`).toISOString(), days,
});

let journey: unknown;
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL) => {
    const url = String(u).split('?')[0]!;
    if (url === '/api/bff/life/journey') return ok(journey);
    if (url === '/api/auth/me') return ({ ok: true, status: 200, json: async () => ({ authenticated: true, user: { piUsername: 's' } }) } as Response);
    if (url === '/api/bff/life/trajectory') return ok({ trajectory: { window_days: 7, entries: 0, active_days: 0, pi_logged: 0, pi_per_week: 0, first_entry_at: null, completed_in_window: 0, projectable: false, goals: [] } });
    return ok({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Today — the week and its trend, as the old card said them', () => {
  const today = () => render(<TodayView onTalk={vi.fn()} onContinue={vi.fn()} onGoals={vi.fn()} onMenu={vi.fn()} onJourney={vi.fn()} />);

  it('a first week: «Your first week with this step.»', async () => {
    journey = { keeping: true, entries: [entry([{ day: ago(1), answer: 'DONE' }])] };
    today();
    await waitFor(() => expect(screen.getByTestId('today-week').textContent).toBe(`${c.week(1, 0)} ${c.trend.first(0)}`));
  });

  it('more done than the week before: the earlier count is said', async () => {
    journey = { keeping: true, entries: [entry([
      { day: ago(1), answer: 'DONE' }, { day: ago(2), answer: 'DONE' }, { day: ago(9), answer: 'DONE' },
    ])] };
    today();
    await waitFor(() => expect(screen.getByTestId('today-week').textContent).toBe(`${c.week(2, 0)} ${c.trend.more(1)}`));
  });

  it('fewer: never a loss — «A new week can start today.»', async () => {
    journey = { keeping: true, entries: [entry([{ day: ago(8), answer: 'DONE' }, { day: ago(9), answer: 'DONE' }])] };
    today();
    await waitFor(() => expect(screen.getByTestId('today-week').textContent).toBe(`${c.week(0, 0)} ${c.trend.fewer(2)}`));
  });

  it('Arabic: the same sentences, in Arabic digits', async () => {
    window.localStorage.setItem('tec_locale', 'ar');
    journey = { keeping: true, entries: [entry([{ day: ago(1), answer: 'DONE' }])] };
    render(<LocaleProvider><TodayView onTalk={vi.fn()} onContinue={vi.fn()} onGoals={vi.fn()} onMenu={vi.fn()} onJourney={vi.fn()} /></LocaleProvider>);
    const ar = stepCopy('ar');
    await waitFor(() => expect(screen.getByTestId('today-week').textContent).toContain(ar.trend.first(0)));
    window.localStorage.removeItem('tec_locale');
  });
});

describe('Lens — the seven bars are read out, day by day', () => {
  it('one image, labelled with every day and its answer; no longer hidden', async () => {
    journey = { keeping: true, entries: [entry([{ day: ago(1), answer: 'DONE' }, { day: ago(2), answer: 'PARTLY' }])] };
    render(<MirrorView onTalk={vi.fn()} />);
    const week = await screen.findByTestId('mirror-week');
    expect(week.getAttribute('aria-hidden')).toBeNull();
    expect(week.getAttribute('role')).toBe('img');
    const label = week.getAttribute('aria-label') ?? '';
    expect(label.startsWith(`${m.weekDots}: `)).toBe(true);
    expect(label).toContain(`${ago(1)} · ${c.dayLabel.DONE}`);
    expect(label).toContain(`${ago(2)} · ${c.dayLabel.PARTLY}`);
    expect(label).toContain(`${TODAY} · ${c.dayLabel.none}`);
    expect(label.slice(`${m.weekDots}: `.length).split(', ')).toHaveLength(7);
  });
});
