/**
 * What the redesign's cash flow may show (A2): each side complete or honestly not; the net computed here,
 * from the exact totals, only when both sides are complete; one bad item → the whole answer unread.
 */
import { describe, it, expect } from 'vitest';
import { readCashflowView } from '@/lib/life/cashflow-view';

const side = (lines: [string, string][]) => ({
  total: (() => { let s = 0n; for (const [, a] of lines) s += BigInt(Math.round(Number(a) * 1e8)); const w = s / 100000000n; const f = (s % 100000000n).toString().padStart(8, '0').replace(/0+$/, ''); return f ? `${w}.${f}` : `${w}`; })(),
  lines: lines.map(([label, amount_pi]) => ({ label, amount_pi, at: '2026-11-03T10:00:00.000Z' })),
});
const answer = (o: Record<string, unknown> = {}) => ({
  period: '2026-11',
  in: side([['commerce', '20'], ['assets', '5.5']]), in_status: null,
  out: side([['ecommerce', '40'], ['life', '7'], ['ecommerce', '25']]), out_status: null,
  net: '999', ...o,
});

describe('a complete reading', () => {
  it('both sides, grouped by app (largest first), and the net in words — computed, not taken from the answer', () => {
    const v = readCashflowView(answer())!;
    expect(v.in).toEqual({ total: '25.5', byApp: [{ app: 'commerce', amount: '20' }, { app: 'assets', amount: '5.5' }] });
    expect(v.out).toEqual({ total: '72', byApp: [{ app: 'ecommerce', amount: '65' }, { app: 'life', amount: '7' }] });
    expect(v.net).toEqual({ sign: 'more_out', amount: '46.5' });
  });

  it('more in than out, and exactly even', () => {
    expect(readCashflowView(answer({ out: side([['life', '0.5']]) }))!.net).toEqual({ sign: 'more_in', amount: '25' });
    expect(readCashflowView(answer({ out: side([['life', '25.5']]) }))!.net).toEqual({ sign: 'even', amount: '0' });
  });

  it('a month with nothing is a complete 0 — an empty side is a fact, not a failure', () => {
    const v = readCashflowView(answer({ in: { total: '0', lines: [] }, out: { total: '0', lines: [] } }))!;
    expect(v.in).toEqual({ total: '0', byApp: [] });
    expect(v.net).toEqual({ sign: 'even', amount: '0' });
  });

  it('exact to the 8th decimal', () => {
    const v = readCashflowView(answer({ in: { total: '0.00000003', lines: [{ label: 'commerce', amount_pi: '0.00000001', at: null }, { label: 'commerce', amount_pi: '0.00000002', at: null }] }, out: { total: '0.00000001', lines: [{ label: 'life', amount_pi: '0.00000001', at: null }] } }))!;
    expect(v.net).toEqual({ sign: 'more_in', amount: '0.00000002' });
  });
});

describe('a side that is not complete: said, and no net', () => {
  it.each([['partial', 'partial'], [502, 'unknown'], [503, 'unknown']])('in_status %s', (status, said) => {
    const v = readCashflowView(answer({ in: null, in_status: status }))!;
    expect(v.in).toBeNull();
    expect(v.inStatus).toBe(said);
    expect(v.out).not.toBeNull();
    expect(v.net).toBeNull();
  });

  it('the out side, the same', () => {
    const v = readCashflowView(answer({ out: null, out_status: 'partial' }))!;
    expect(v.outStatus).toBe('partial');
    expect(v.net).toBeNull();
  });
});

describe('every item checked; one bad item → the whole answer unread', () => {
  const del = (k: string) => { const a: Record<string, unknown> = answer(); delete a[k]; return a; };
  it.each([
    ['not an object', null],
    ['a bad period', answer({ period: '2026-13' })],
    ['in missing (undefined is not null)', del('in')],
    ['in_status missing', del('in_status')],
    ['out_status missing', del('out_status')],
    ['a side with a status beside it', answer({ in_status: 'partial' })],
    ['a missing side with no reason', answer({ in: null, in_status: null })],
    ['a status of another kind', answer({ in: null, in_status: 'ok' })],
    ['a status out of range', answer({ in: null, in_status: 42 })],
    ['a side that is not an object', answer({ in: 'x' })],
    ['lines not a list', answer({ in: { total: '0', lines: {} } })],
    ['a total that is a number', answer({ in: { total: 25.5, lines: side([['commerce', '25.5']]).lines } })],
    ['a total its lines do not add up to', answer({ in: { ...side([['commerce', '20']]), total: '21' } })],
    ['a line that is not an object', answer({ in: { total: '0', lines: [3] } })],
    ['a line with no label', answer({ in: { total: '5', lines: [{ amount_pi: '5', at: null }] } })],
    ['a line with an empty label', answer({ in: { total: '5', lines: [{ label: '', amount_pi: '5', at: null }] } })],
    ['a line amount as a number', answer({ in: { total: '5', lines: [{ label: 'commerce', amount_pi: 5, at: null }] } })],
    ['a line amount that is not an amount', answer({ in: { total: '5', lines: [{ label: 'commerce', amount_pi: '-5', at: null }] } })],
    ['a line with a bad date', answer({ in: { total: '5', lines: [{ label: 'commerce', amount_pi: '5', at: 7 }] } })],
  ])('%s', (_name, raw) => { expect(readCashflowView(raw)).toBeNull(); });

  it('a bad line on a side is refused even when the other side is not complete', () => {
    expect(readCashflowView(answer({ out: null, out_status: 502, in: { total: '5', lines: [{ label: 'commerce', amount_pi: 'x', at: null }] } }))).toBeNull();
  });
});
