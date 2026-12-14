/**
 * B1 — Life Memory, the screen (plan §4 B1; approved Mockup 2): reads only, nothing kept on the device;
 * JOURNEY off → only that sentence; obstacles collapsed; the filter; a part that could not be read is said;
 * words in the person's own script, never translated; Arabic digits on Arabic screens.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import React from 'react';
import { LocaleProvider } from '@/lib/i18n';
import { MemoryView } from '../app/app/redesign/mirror/MemoryView';
import { memoryCopy } from '@/lib/life/memory-copy';
import { mirrorCopy } from '@/lib/life/mirror-copy';
import type { Journey, JourneyEntry } from '@/lib-client/life/journey';
import { JOURNEY_READ_CAP } from '@/lib/life/deletion-count';

const k = memoryCopy('en');
const m = mirrorCopy('en');
const at = (day: string) => new Date(`${day}T10:00:00`).toISOString();
const entry = (id: string, day: string, o: Partial<JourneyEntry> = {}): JourneyEntry =>
  ({ id, problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: at(day), ...o });
const J: Journey = { keeping: true, entries: [
  entry('e1', '2026-11-12', { helped: 'A walk right after lunch', triggers: 'Bored late at night' }),
  entry('e2', '2026-11-26', { step_outcome: 'PARTLY', measure_kind: 'NUMBER', measure_label: 'Cigarettes a day', measure_period: 'DAY',
    baseline_value: 15, baseline_at: at('2026-11-20'), followup_value: 9, followup_at: at('2026-11-26'), followup_status: 'MEASURED' }),
] };

const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const fail = () => ({ ok: false, status: 502, json: async () => ({ error: 'down' }) } as Response);
let calls: { url: string; method: string }[];
let goals: () => Response; let self: () => Response;
beforeEach(() => {
  calls = [];
  goals = () => ok({ goals: [{ id: 'g1', title: 'Smoke less', status: 'ACTIVE', created_at: at('2026-11-02') }] });
  self = () => ok({ keeping: true, statement: 'I am someone who runs my time', updated_at: at('2026-11-04') });
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u); calls.push({ url, method: init?.method ?? 'GET' });
    if (url === '/api/bff/life/goals') return goals();
    if (url === '/api/bff/life/self') return self();
    return fail();
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const view = (journey: Journey | null = J, state: 'loading' | 'failed' | 'ok' = 'ok', onRetry = vi.fn()) =>
  render(<MemoryView journey={journey} journeyState={state} onRetryJourney={onRetry} />);

describe('what it shows', () => {
  it('newest first; each item says its date, its kind and its source; words in the person’s own script', async () => {
    view();
    const list = await screen.findByTestId('memory-list');
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-testid'))).toEqual([
      'memory-item-measure', 'memory-item-helped', 'memory-item-obstacle', 'memory-item-becoming', 'memory-item-goal_started']);
    expect(items[1]!.textContent).toContain(`${k.kind.helped} · ${k.source.summary}`);
    const text = within(items[1]!).getByTestId('memory-text');
    expect(text.tagName).toBe('BDI');
    expect(text.textContent).toBe('«A walk right after lunch»');
    expect(text.closest('[translate="no"]')).not.toBeNull();
  });

  it('a measure: both numbers, the step then, and that the step is not called the cause', async () => {
    view();
    const mm = await screen.findByTestId('memory-measure');
    expect(mm.textContent).toContain('Cigarettes a day');
    expect(mm.textContent).toContain('15');
    expect(mm.textContent).toContain('9');
    expect(mm.textContent).toContain(k.measureNote);
    expect(mm.textContent).toContain('«partly»');
    expect(mm.textContent).toContain(' → ');
  });

  it('an obstacle is collapsed until the person opens it', async () => {
    view();
    const ob = await screen.findByTestId('memory-item-obstacle');
    expect(ob.textContent).not.toContain('Bored late at night');
    const show = within(ob).getByTestId('memory-obstacle-show');
    expect(show.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(show);
    expect(ob.textContent).toContain('Bored late at night');
    fireEvent.click(within(ob).getByTestId('memory-obstacle-hide'));
    expect(ob.textContent).not.toContain('Bored late at night');
  });

  it('the filter shows only its kinds, and says when there is none', async () => {
    view();
    await screen.findByTestId('memory-list');
    fireEvent.click(screen.getByTestId('memory-filter-results'));
    expect(screen.getByTestId('memory-filter-results').getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByTestId('memory-list')).getAllByRole('listitem').map((li) => li.getAttribute('data-testid')))
      .toEqual(['memory-item-measure', 'memory-item-goal_started']);
    cleanup();
    view({ keeping: true, entries: [entry('e1', '2026-11-12', { helped: 'x' })] });
    fireEvent.click(await screen.findByTestId('memory-filter-obstacles'));
    expect(screen.getByTestId('memory-empty').textContent).toBe(k.noneFilter);
  });

  it('long memories show 20 at a time', async () => {
    view({ keeping: true, entries: Array.from({ length: 25 }, (_, n) => entry(`e${n}`, '2026-11-10', { helped: `h${n}` })) });
    const list = await screen.findByTestId('memory-list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(20);
    fireEvent.click(screen.getByTestId('memory-more'));
    await waitFor(() => expect(within(screen.getByTestId('memory-list')).getAllByRole('listitem')).toHaveLength(27));
  });
});

describe('privacy and honesty', () => {
  it('JOURNEY off → only that sentence: no item, no goal title, no sentence', async () => {
    view({ keeping: false, entries: J.entries });
    expect((await screen.findByTestId('memory-off')).textContent).toBe(k.off);
    expect(screen.queryByTestId('memory-list')).toBeNull();
    expect(screen.getByTestId('mirror-memory').textContent).not.toMatch(/Smoke less|runs my time|lunch/);
  });

  it('reads only — GET on goals and self, nothing written, nothing kept on the device', async () => {
    const set = vi.spyOn(Storage.prototype, 'setItem');
    view();
    await screen.findByTestId('memory-list');
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
    expect(calls.map((c) => c.url).sort()).toEqual(['/api/bff/life/goals', '/api/bff/life/self']);
    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
  });

  it('goals that cannot be read: said, the rest still shown, and a retry', async () => {
    goals = fail;
    view();
    expect((await screen.findByTestId('memory-goals-failed')).textContent).toBe(k.goalsFailed);
    expect(screen.queryByTestId('memory-item-goal_started')).toBeNull();
    expect(screen.getByTestId('memory-item-helped')).toBeTruthy();
    goals = () => ok({ goals: [{ id: 'g1', title: 'Smoke less', status: 'ACTIVE', created_at: at('2026-11-02') }] });
    fireEvent.click(screen.getByTestId('memory-retry'));
    await screen.findByTestId('memory-item-goal_started');
    expect(screen.queryByTestId('memory-goals-failed')).toBeNull();
  });

  it('«I’m becoming…» that cannot be read is said', async () => {
    self = fail;
    view();
    expect((await screen.findByTestId('memory-self-failed')).textContent).toBe(k.selfFailed);
  });

  it('a record with no readable date is counted and said; the cap is said', async () => {
    const many = Array.from({ length: JOURNEY_READ_CAP }, (_, n) => entry(`e${n}`, '2026-11-01'));
    many[0] = { ...many[0]!, helped: 'x', created_at: 'not a date' };
    view({ keeping: true, entries: many });
    expect((await screen.findByTestId('memory-skipped')).textContent).toBe('1 of your records couldn’t be read, so they are not shown.');
    expect(screen.getByTestId('memory-capped').textContent).toBe(k.capped);
  });

  it('the journey could not be read: said, with a retry that asks the mirror to read it again', () => {
    const onRetry = vi.fn();
    view(null, 'failed', onRetry);
    fireEvent.click(within(screen.getByTestId('memory-failed')).getByRole('button', { name: m.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('nothing is read that will not be shown (owner review of #143)', () => {
  it('JOURNEY off → the goals and «I’m becoming…» are never requested', async () => {
    view({ keeping: false, entries: J.entries });
    await screen.findByTestId('memory-off');
    await new Promise((r) => setTimeout(r, 30));
    expect(calls).toEqual([]);
  });

  it('while the journey is loading or could not be read → nothing is requested', async () => {
    view(null, 'loading');
    await new Promise((r) => setTimeout(r, 30));
    cleanup();
    view(null, 'failed');
    await screen.findByTestId('memory-failed');
    await new Promise((r) => setTimeout(r, 30));
    expect(calls).toEqual([]);
  });

  it('once the journey is read with keeping on → read, once each', async () => {
    const r = view(null, 'loading');
    expect(calls).toEqual([]);
    r.rerender(<MemoryView journey={J} journeyState="ok" onRetryJourney={vi.fn()} />);
    await screen.findByTestId('memory-list');
    expect(calls.map((c) => c.url).sort()).toEqual(['/api/bff/life/goals', '/api/bff/life/self']);
  });

  it('«I’m becoming…» whose own keeping says off is not shown', async () => {
    self = () => ok({ keeping: false, statement: 'I am someone who runs my time', updated_at: at('2026-11-04') });
    view();
    await screen.findByTestId('memory-list');
    expect(screen.queryByTestId('memory-item-becoming')).toBeNull();
    expect(screen.getByTestId('mirror-memory').textContent).not.toContain('runs my time');
  });
});

describe('Arabic', () => {
  it('Arabic words and digits in what Life writes; the person’s words untouched', async () => {
    localStorage.setItem('tec_locale', 'ar');
    render(<LocaleProvider><MemoryView journey={J} journeyState="ok" onRetryJourney={vi.fn()} /></LocaleProvider>);
    const mm = await screen.findByTestId('memory-measure');
    expect(mm.textContent).toContain('١٥');
    expect(mm.textContent).toContain('٩');
    expect(mm.textContent).toContain(' ← ');                        // before ← after, read right to left
    expect(screen.getByTestId('memory-item-measure').textContent).toContain('نتيجة · قياس قبل وبعد');
    expect(screen.getByTestId('memory-item-measure').textContent).not.toContain('قياس قبل وبعد · قياس');
    expect(screen.getByRole('heading').textContent).toBe('ذاكرة رحلتك');
    expect(screen.getByTestId('memory-item-helped').textContent).toContain('«A walk right after lunch»');
    const life = screen.getByTestId('mirror-memory').cloneNode(true) as HTMLElement;
    life.querySelectorAll('bdi').forEach((b) => b.remove());   // the person's own words are theirs
    expect(life.textContent).not.toMatch(/[0-9]/);
  });
});
