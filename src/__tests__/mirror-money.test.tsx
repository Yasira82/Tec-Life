/**
 * A2 — cash flow in «My mirror › Month» (owner, 2026-11-28; KB plan §4 A2). The existing route only;
 * Month only; a side that is not complete is said, never 0; no net unless both sides are complete; the net
 * in words; the rest of the mirror keeps working when this part fails; digits follow the screen's language.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import React from 'react';
import { LocaleProvider } from '@/lib/i18n';
import { MirrorView } from '../app/app/redesign/mirror/MirrorView';
import { MirrorMoney } from '../app/app/redesign/mirror/MirrorMoney';
import { mirrorCopy } from '@/lib/life/mirror-copy';
import { cashflowCopy } from '@/lib/life/cashflow-copy';

const m = mirrorCopy('en');
const k = cashflowCopy('en');
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const fail = () => ({ ok: false, status: 502, json: async () => ({ error: 'down' }) } as Response);

const full = {
  period: '2026-11',
  in: { total: '25.5', lines: [{ label: 'commerce', amount_pi: '20', at: null }, { label: 'assets', amount_pi: '5.5', at: null }] }, in_status: null,
  out: { total: '72', lines: [{ label: 'ecommerce', amount_pi: '65', at: null }, { label: 'life', amount_pi: '7', at: null }] }, out_status: null,
  net: '-46.5',
};

let calls: string[];
let cash: () => Response;
beforeEach(() => {
  calls = [];
  cash = () => ok(full);
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u); calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url.startsWith('/api/bff/life/cashflow')) return cash();
    if (url === '/api/bff/life/journey') return ok({ keeping: true, entries: [] });
    if (url.startsWith('/api/bff/life/trajectory')) return ok({ trajectory: { active_days: 2, completed_in_window: 1 } });
    return fail();
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('where it shows', () => {
  it('under «Month» only — Week and 3 months neither show nor read it', async () => {
    render(<MirrorView onTalk={vi.fn()} />);
    await screen.findByTestId('stat-progress-days');
    expect(screen.queryByTestId('mirror-money')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: m.period.m3 }));
    await waitFor(() => expect(calls.some((c) => c.includes('window_days=90'))).toBe(true));
    expect(screen.queryByTestId('mirror-money')).toBeNull();
    expect(calls.some((c) => c.includes('/cashflow'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: m.period.month }));
    await screen.findByTestId('money-in-value');
    expect(calls.filter((c) => c.includes('/cashflow'))).toEqual(['GET /api/bff/life/cashflow']);   // read only, the existing route
  });

  it('when it cannot be read, it says so with a retry — and the rest of the mirror keeps working', async () => {
    cash = fail;
    render(<MirrorView onTalk={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: m.period.month }));
    const failed = await screen.findByTestId('money-failed');
    expect(screen.getByTestId('stat-progress-days').textContent).toContain('2');
    cash = () => ok(full);
    fireEvent.click(within(failed).getByRole('button', { name: m.retry }));
    await screen.findByTestId('money-in-value');
  });
});

describe('what it says', () => {
  it('both sides, the calendar month named, and the net in words', async () => {
    render(<MirrorMoney />);
    expect((await screen.findByTestId('money-in-value')).textContent).toBe('25.5π');
    expect(screen.getByTestId('money-out-value').textContent).toBe('72π');
    expect(screen.getByTestId('money-net').textContent).toBe('Out is more than in by 46.5π');
    expect(screen.getByRole('heading').textContent).toBe('Money in November');
    expect(screen.getByTestId('mirror-money').textContent).toContain(k.calendar);
    expect(screen.getByTestId('mirror-money').textContent).toContain(k.rewards);
  });

  it('by app: each app beside its own amount, in its own isolated element', async () => {
    render(<MirrorMoney />);
    await screen.findByTestId('money-by-app');
    const chip = screen.getByTestId('money-out-apps-ecommerce');
    expect(chip.tagName).toBe('BDI');
    expect(chip.textContent).toBe('Ecommerce 65π');
    expect(screen.getByTestId('money-in-apps-assets').textContent).toBe('Assets 5.5π');
  });

  it('a side read only in part: said, no figure, no net — and the other side still shown', async () => {
    cash = () => ok({ ...full, in: null, in_status: 'partial' });
    render(<MirrorMoney />);
    expect((await screen.findByTestId('money-in-value')).textContent).toBe(k.partial);
    expect(screen.getByTestId('money-out-value').textContent).toBe('72π');
    expect(screen.getByTestId('money-net').textContent).toBe(k.noNet);
    expect(screen.queryByTestId('money-in-apps')).toBeNull();
  });

  it('a side that could not be read: said, never 0, and a retry that reads again', async () => {
    cash = () => ok({ ...full, out: null, out_status: 502 });
    render(<MirrorMoney />);
    expect((await screen.findByTestId('money-out-value')).textContent).toBe(k.unknown);
    expect(screen.getByTestId('money-out').textContent).not.toMatch(/\b0\b/);
    expect(screen.getByTestId('money-net').textContent).toBe(k.noNet);
    cash = () => ok(full);
    fireEvent.click(screen.getByTestId('money-retry'));
    await waitFor(() => expect(screen.getByTestId('money-out-value').textContent).toBe('72π'));
  });

  it('partial: explained as a fixed limit, and no retry is offered — reading again cannot pass it (owner review of #140)', async () => {
    cash = () => ok({ ...full, out: null, out_status: 'partial' });
    render(<MirrorMoney />);
    expect((await screen.findByTestId('money-out-value')).textContent).toBe(k.partial);
    expect(screen.getByTestId('money-partial-why').textContent).toBe(k.partialWhy);
    expect(screen.queryByTestId('money-retry')).toBeNull();
    expect(screen.queryByRole('button', { name: m.retry })).toBeNull();
  });

  it('a retry clears the earlier figures at once — none stand in while the new read is out (owner review of #140)', async () => {
    cash = () => ok({ ...full, out: null, out_status: 502 });
    render(<MirrorMoney />);
    expect((await screen.findByTestId('money-in-value')).textContent).toBe('25.5π');
    let release: (r: Response) => void = () => {};
    cash = () => new Promise<Response>((res) => { release = res; }) as unknown as Response;
    fireEvent.click(screen.getByTestId('money-retry'));
    await waitFor(() => expect(screen.queryByTestId('money-in-value')).toBeNull());
    expect(screen.getByTestId('mirror-money').textContent).not.toContain('25.5');
    expect(screen.getByTestId('mirror-money').querySelector('[aria-busy="true"]')).not.toBeNull();
    release(fail());
    await screen.findByTestId('money-failed');
  });

  it('a retry that fails after a good reading: the failure is said, and the old figures are gone (owner review of #140)', async () => {
    cash = () => ok({ ...full, out: null, out_status: 503 });
    render(<MirrorMoney />);
    expect((await screen.findByTestId('money-in-value')).textContent).toBe('25.5π');
    cash = fail;
    fireEvent.click(screen.getByTestId('money-retry'));
    await screen.findByTestId('money-failed');
    expect(screen.getByTestId('mirror-money').textContent).not.toMatch(/25\.5|72/);
    expect(screen.queryByTestId('money-net')).toBeNull();
  });

  it.each([
    ['a total its lines do not add up to', { ...full, in: { ...full.in, total: '26' } }],
    ['a side with a status beside it', { ...full, out_status: 502 }],
    ['a malformed line', { ...full, out: { total: '72', lines: [{ label: 'ecommerce' }] } }],
    ['an empty object', {}],
  ])('%s → unread with a retry, nothing shown as a figure', async (_n, data) => {
    cash = () => ok(data);
    render(<MirrorMoney />);
    await screen.findByTestId('money-failed');
    expect(screen.queryByTestId('money-in-value')).toBeNull();
    expect(screen.queryByTestId('money-net')).toBeNull();
  });
});

describe('Arabic', () => {
  it('Arabic digits and words; no Western digit anywhere in the section', async () => {
    localStorage.setItem('tec_locale', 'ar');
    render(<LocaleProvider><MirrorMoney /></LocaleProvider>);
    await waitFor(() => expect(screen.getByTestId('money-net').textContent).toBe('الخارج أكثر من الداخل بـ ٤٦٫٥π'));
    expect(screen.getByTestId('money-in-value').textContent).toBe('٢٥٫٥π');
    expect(screen.getByRole('heading').textContent).toBe('أموالك في نوفمبر');
    expect(screen.getByTestId('mirror-money').textContent).not.toMatch(/[0-9]/);
  });
});
