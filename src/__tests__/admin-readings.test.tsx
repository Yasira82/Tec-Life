/**
 * The owner's three readings, folded in one section (owner review of 3 Dec 2026). The service decides who sees
 * them (403 to anyone not an admin); the section draws nothing — not even its heading — until one reading is
 * available (rendered, inside the still-closed fold); the 503 «deletion open» counts as on screen (only an admin gets it), any other 503 does not. Three
 * requests, no more. Closed by default; the button's aria-expanded and the region's `hidden` move together.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { AdminReadings } from '../app/app/redesign/me/AdminReadings';
import { OutcomesReading } from '../app/app/components/OutcomesReading';
import { meCopy } from '@/lib/life/me-copy';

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
const adminCalls = () => vi.mocked(fetch).mock.calls.filter(([u]) => String(u).startsWith('/api/bff/life/admin/'));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('AdminReadings', () => {
  it('not an admin (403 ×3): no heading, no space, three requests', async () => {
    stub({ 'session-counts': DENY, outcomes: DENY, 'step-days-distribution': DENY });
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
    await new Promise((r) => setTimeout(r, 20));
    expect((screen.getByTestId('admin-readings') as HTMLElement).hidden).toBe(true);
    expect(screen.queryByTestId('admin-readings-toggle')).toBeNull();
    expect(screen.queryByText(m.adminReadings)).toBeNull();
  });

  it('an admin (one reading answers): the heading, closed; tapping opens it, and aria-expanded follows', async () => {
    stub({ 'session-counts': DENY, outcomes: { status: 200, body: { success: true, data: outcomes } }, 'step-days-distribution': DENY });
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
    expect(adminCalls()).toHaveLength(3);
  });

  it('503 DELETION_OPEN counts as shown (only an admin gets it)', async () => {
    stub({ 'session-counts': DENY, outcomes: DENY, 'step-days-distribution': { status: 503, body: { error: 'DELETION_OPEN' } } });
    render(<AdminReadings />);
    expect(await screen.findByTestId('admin-readings-toggle')).toBeTruthy();
  });

  it('any other 503 shows nothing', async () => {
    const down: Answer = { status: 503, body: { error: 'UNAVAILABLE' } };
    stub({ 'session-counts': down, outcomes: down, 'step-days-distribution': down });
    render(<AdminReadings />);
    await waitFor(() => expect(adminCalls()).toHaveLength(3));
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
