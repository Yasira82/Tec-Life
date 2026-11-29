/**
 * Digits follow the screen's language in the parts the redesign reuses (Pace, Goal insights), and the
 * budget's «spent with no cap» keeps each amount beside its own app in an RTL line (owner, 29 Nov 2026 —
 * seen in Pi Browser: «Life Ecommerce ٦٥π · ١٠π», amounts beside the wrong apps).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import React from 'react';
import { LocaleProvider } from '@/lib/i18n';
import { Pace } from '../app/app/components/Pace';
import { LifeInsights } from '../app/app/components/LifeInsights';
import { MeBudget } from '../app/app/redesign/me/MeBudget';

const trajectory = {
  projectable: true, pi_per_week: 12.5, active_days: 6, window_days: 30, completed_in_window: 2,
  goals: [{ id: 'g1', title: 'Save 100 for 2027', eta_days: 14 }],
};
const insights = {
  total: 3, byStatus: { ARCHIVED: 1 }, completionRate: 67, trackers: 2, reached: 1,
  funding: { targetSum: 128, progressSum: 108, pct: 84 },
};
const budget = {
  period: '2026-11', lines: [], spent_total: '89', spent_status: null,
  unallocated: [{ source: 'ecommerce', spent_pi: '65' }, { source: 'life', spent_pi: '10' }, { source: 'assets', spent_pi: '4' }],
};

const stub = () => vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL) => {
  const url = String(u);
  const body = url.startsWith('/api/bff/life/trajectory') ? { success: true, data: { trajectory } }
    : url === '/api/bff/life/goals/insights' ? { pro: true, insights }
    : { success: true, data: budget };
  return { ok: true, status: 200, json: async () => body } as Response;
}));

const inArabic = (ui: React.ReactElement) => {
  localStorage.setItem('tec_locale', 'ar');
  return render(<LocaleProvider>{ui}</LocaleProvider>);
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('Pace', () => {
  it('Arabic: every figure in Arabic digits; the goal title stays as typed', async () => {
    stub();
    const { container } = inArabic(<Pace />);
    await waitFor(() => expect(container.textContent).toContain('١٢٫٥'));
    const text = container.textContent!;
    expect(text).toContain('٣٠');      // the window
    expect(text).toContain('٦');       // active days
    expect(text).toContain('١٤');      // the ETA
    expect(text).toContain('Save 100 for 2027');
    expect(text.replace('Save 100 for 2027', '')).not.toMatch(/[0-9]/);
  });

  it('English: digits unchanged', async () => {
    stub();
    const { container } = render(<Pace />);
    await waitFor(() => expect(container.textContent).toContain('12.5'));
    expect(container.textContent).toContain('last 30 days');
  });
});

describe('Goal insights', () => {
  it('Arabic: rate, reached, archived and funding in Arabic digits', async () => {
    stub();
    const { container } = inArabic(<LifeInsights />);
    await waitFor(() => expect(container.textContent).toContain('٦٧%'));
    const text = container.textContent!;
    expect(text).toContain('١/٢');
    expect(text).toContain('١٠٨ / ١٢٨ · ٨٤%');
    expect(text).not.toMatch(/[0-9]/);
  });

  it('English: digits unchanged', async () => {
    stub();
    const { container } = render(<LifeInsights />);
    await waitFor(() => expect(container.textContent).toContain('67%'));
    expect(container.textContent).toContain('108 / 128 · 84%');
  });
});

describe('Budget — spent with no cap', () => {
  it('each app and its amount sit together in their own direction-isolated element', async () => {
    stub();
    inArabic(<MeBudget />);
    const chip = await screen.findByTestId('budget-unallocated-ecommerce');
    expect(chip.tagName).toBe('BDI');
    expect(chip.textContent).toBe('Ecommerce ٦٥π');
    expect(screen.getByTestId('budget-unallocated-life').textContent).toBe('Life ١٠π');
    expect(screen.getByTestId('budget-unallocated-assets').textContent).toBe('Assets ٤π');
    // The name and the amount are each isolated too, so «π» and the digits never join a neighbour.
    expect(chip.querySelectorAll('bdi')).toHaveLength(2);
  });
});
