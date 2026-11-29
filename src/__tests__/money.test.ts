/**
 * L1 — the pure half of budget + cash flow (lib/life/money.ts).
 *
 * Exact π arithmetic (micro-units, never floats), UTC month bounds, and the one
 * rule that matters most: an amount that could not be read is `null`, and a
 * null never becomes a 0 on any line (C-47 §10 E1).
 */
import { describe, it, expect } from 'vitest';
import {
  currentPeriod, periodBounds, toMicro, fromMicro, spentBySource, composeBudget, netOf, payoutsIn, paymentsOut,
} from '@/lib/life/money';

describe('periods', () => {
  it('names the UTC month and bounds it as [first, next first)', () => {
    expect(currentPeriod(new Date('2026-10-06T23:30:00Z'))).toBe('2026-10');
    expect(currentPeriod(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12');
    expect(periodBounds('2026-10')).toEqual({ from: '2026-10-01T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' });
    expect(periodBounds('2026-12')).toEqual({ from: '2026-12-01T00:00:00.000Z', to: '2027-01-01T00:00:00.000Z' });
  });
});

describe('exact π', () => {
  it('round-trips decimals without float drift', () => {
    expect(fromMicro(toMicro('0.1')! + toMicro('0.2')!)).toBe('0.3');
    expect(fromMicro(toMicro('12.5')!)).toBe('12.5');
    expect(fromMicro(toMicro('40')!)).toBe('40');
    expect(fromMicro(toMicro('0.00000001')!)).toBe('0.00000001');
    expect(fromMicro(toMicro(100)!)).toBe('100');
  });

  it('refuses what is not an exact amount', () => {
    for (const bad of ['', 'abc', '-1', '1e3', '1.123456789', '1,5', null, undefined, NaN, Infinity]) {
      expect(toMicro(bad)).toBeNull();
    }
  });
});

describe('spentBySource — completed payments by the app they were for', () => {
  it('sums per source and in total, and counts what it had to skip', () => {
    const out = spentBySource([
      { amount: '10', status: 'completed', source: 'ecommerce' },
      { amount: '2.5', status: 'completed', source: 'ecommerce' },
      { amount: '5', status: 'completed', source: 'assets' },
      { amount: '7', status: 'completed' },                       // no source → other
      { amount: '99', status: 'cancelled', source: 'ecommerce' }, // not completed → skipped
      { amount: 'x', status: 'completed', source: 'assets' },     // not an amount → skipped
    ]);
    expect(out.by_source).toEqual({ ecommerce: '12.5', assets: '5', other: '7' });
    expect(out.total).toBe('24.5');
    expect(out.skipped).toBe(2);
  });
});

describe('composeBudget — a null never becomes a 0', () => {
  const caps = [{ category: 'ecommerce', cap_pi: '40' }, { category: 'assets', cap_pi: '10' }];

  it('puts the owning service\'s number beside each cap, with a bar and an over flag', () => {
    const { lines, unallocated } = composeBudget(caps, { by_source: { ecommerce: '12.5', assets: '12', tec: '3' } });
    expect(lines).toEqual([
      { category: 'ecommerce', cap_pi: '40', spent_pi: '12.5', pct: 31.25, over: false },
      { category: 'assets',    cap_pi: '10', spent_pi: '12',   pct: 100,   over: true },
    ]);
    expect(unallocated).toEqual([{ source: 'tec', spent_pi: '3' }]);
  });

  it('a cap with nothing spent against it reads 0 ONLY when spending was read', () => {
    const { lines } = composeBudget(caps, { by_source: {} });
    expect(lines[0]).toMatchObject({ spent_pi: '0', pct: 0, over: false });
  });

  it('when spending could not be read, every line is null — no bar, no over, no 0', () => {
    const { lines, unallocated } = composeBudget(caps, null);
    for (const l of lines) expect(l).toMatchObject({ spent_pi: null, pct: null, over: null });
    expect(unallocated).toEqual([]);
    expect(JSON.stringify(lines)).not.toMatch(/"spent_pi":"0"/);
  });
});

describe('cash flow', () => {
  it('in = payouts SENT to this person inside the month, named by the marketplace', () => {
    const inn = payoutsIn([
      { status: 'SENT', amount: '3', sent_at: '2026-10-02T10:00:00Z', source: 'order' },
      { status: 'SENT', amount: '1.5', sent_at: '2026-10-20T10:00:00Z', source: 'asset_listing' },
      { status: 'OWED', amount: '9', created_at: '2026-10-03T10:00:00Z', source: 'order' },     // not sent → not in
      { status: 'SENT', amount: '4', sent_at: '2026-09-30T23:59:59Z', source: 'order' },        // last month
    ], '2026-10');
    expect(inn.total).toBe('4.5');
    expect(inn.lines.map((l) => l.label)).toEqual(['commerce', 'assets']);
  });

  it('out = completed payments, named by the app', () => {
    const out = paymentsOut([
      { amount: '10', status: 'completed', source: 'ecommerce', created_at: '2026-10-05T00:00:00Z' },
      { amount: '1', status: 'failed', source: 'ecommerce' },
    ]);
    expect(out).toEqual({ total: '10', lines: [{ label: 'ecommerce', amount_pi: '10', at: '2026-10-05T00:00:00Z' }] });
  });

  it('net exists only when BOTH sides are known, and carries its sign', () => {
    const inn = { total: '4.5', lines: [] }; const out = { total: '10', lines: [] };
    expect(netOf(inn, out)).toBe('-5.5');
    expect(netOf({ total: '12', lines: [] }, out)).toBe('2');
    expect(netOf(null, out)).toBeNull();
    expect(netOf(inn, null)).toBeNull();
  });
});

// Owner review of Tec-Life #136 — the readers behind both routes.
import { readPaymentHistory, readPayoutsIn, paymentsOutCounted, UNREADABLE, PAYOUTS_READ_CAP } from '@/lib/life/money';

describe('readPaymentHistory — complete only when hasNext is explicitly false and the list is a list', () => {
  const row = { amount: '1', status: 'completed' };
  it.each([
    [undefined, 'unreadable'], [null, 'unreadable'], [{}, 'unreadable'],
    [{ payments: [row] }, 'unreadable'],
    [{ payments: [row], pagination: {} }, 'unreadable'],
    [{ payments: [row], pagination: { hasNext: null } }, 'unreadable'],
    [{ payments: null, pagination: { hasNext: false } }, 'unreadable'],
    [{ payments: [row, 'x'], pagination: { hasNext: false } }, 'unreadable'],
    [{ payments: [row], pagination: { hasNext: true } }, 'partial'],
    [{ payments: [], pagination: { hasNext: false } }, 'complete'],
  ])('%j → %s', (data, kind) => { expect(readPaymentHistory(data).kind).toBe(kind); });

  it('the status for an unreadable answer is 502', () => { expect(UNREADABLE).toBe(502); });
});

describe('paymentsOutCounted — rows it could not count are counted', () => {
  it('skipped = not completed or not an exact amount', () => {
    const r = paymentsOutCounted([{ amount: '2', status: 'completed' }, { amount: 'x', status: 'completed' }, { amount: '3', status: 'failed' }]);
    expect(r.skipped).toBe(2);
    expect(r.side.total).toBe('2');
  });
});

describe('readPayoutsIn — the newest 200, never a cut list read as complete', () => {
  const SENT = { status: 'SENT', amount: '3', sent_at: '2026-10-02T10:00:00Z', created_at: '2026-10-01T10:00:00Z' };
  it('cap is the service’s 200', () => { expect(PAYOUTS_READ_CAP).toBe(200); });
  it('an OWED payout with no amount does not matter; a SENT one does', () => {
    expect(readPayoutsIn({ payouts: [SENT, { status: 'OWED' }] }, '2026-10').kind).toBe('complete');
    expect(readPayoutsIn({ payouts: [SENT, { status: 'SENT' }] }, '2026-10').kind).toBe('unreadable');
  });
  it('at the 200 cap → partial, whatever the dates (the list is cut by created_at, the month counts sent_at)', () => {
    const inMonth = Array.from({ length: 200 }, () => ({ ...SENT }));
    expect(readPayoutsIn({ payouts: inMonth }, '2026-10').kind).toBe('partial');
    const reachesBack = [...inMonth.slice(1), { ...SENT, created_at: '2025-01-01T00:00:00Z' }];
    expect(readPayoutsIn({ payouts: reachesBack }, '2026-10').kind).toBe('partial');
  });
  it('a date must be a real instant: sent_at when present, else created_at', () => {
    expect(readPayoutsIn({ payouts: [{ ...SENT, sent_at: 'nope' }] }, '2026-10').kind).toBe('unreadable');
    expect(readPayoutsIn({ payouts: [{ status: 'SENT', amount: '3', created_at: 'nope' }] }, '2026-10').kind).toBe('unreadable');
    const r = readPayoutsIn({ payouts: [{ status: 'SENT', amount: '3', created_at: '2026-10-09T00:00:00Z' }] }, '2026-10');
    expect(r.kind === 'complete' && r.side.total).toBe('3');
  });
  it('no payouts at all is a complete 0', () => {
    const r = readPayoutsIn({ payouts: [] }, '2026-10');
    expect(r).toEqual({ kind: 'complete', side: { total: '0', lines: [] } });
  });
});

// Owner review of #137 — a payout timestamp is accepted only in the shape commerce actually sends.
import { isoInstant } from '@/lib/life/money';

describe('isoInstant — strict ISO 8601, a real calendar instant', () => {
  it.each([
    ['2026-10-02T10:00:00.000Z', '2026-10-02T10:00:00.000Z'],      // what commerce sends (toISOString)
    ['2026-10-02T10:00:00Z', '2026-10-02T10:00:00.000Z'],
    ['2026-10-02T10:00:00.5Z', '2026-10-02T10:00:00.500Z'],
    ['2026-11-01T01:00:00+02:00', '2026-10-31T23:00:00.000Z'],      // an offset, kept by converting to UTC
    ['2026-10-31T22:30:00-05:30', '2026-11-01T04:00:00.000Z'],
    ['2028-02-29T00:00:00Z', '2028-02-29T00:00:00.000Z'],           // a real leap day
    ['2026-10-02T10:00:00+14:00', '2026-10-01T20:00:00.000Z'],
  ])('%s → %s', (raw, iso) => { expect(isoInstant(raw)).toBe(iso); });

  it.each([
    ['not a date', 'nope'], ['empty', ''], ['a number', 1727863200000], ['null', null],
    ['Date.parse-compatible, not ISO', 'Oct 2 2026'],
    ['RFC 2822', 'Fri, 02 Oct 2026 10:00:00 GMT'],
    ['a date with no time', '2026-10-02'],
    ['no T', '2026-10-02 10:00:00Z'],
    ['no zone', '2026-10-02T10:00:00'],
    ['30 February (Date.parse rolls it into March)', '2026-02-30T10:00:00Z'],
    ['29 February in a common year', '2026-02-29T00:00:00Z'],
    ['month 13', '2026-13-01T00:00:00Z'],
    ['hour 24', '2026-10-02T24:00:00Z'],
    ['a leap second', '2026-10-02T23:59:60Z'],
    ['an offset beyond +14:00', '2026-10-02T10:00:00+15:00'],
    ['offset minutes ≥ 60', '2026-10-02T10:00:00+02:60'],
    ['an offset with no colon', '2026-10-02T10:00:00+0200'],
    ['too many fraction digits', '2026-10-02T10:00:00.1234Z'],
  ])('%s → null', (_name, raw) => { expect(isoInstant(raw)).toBeNull(); });
});

// Owner review of #136 — the caps are read strictly; a missing or malformed list is never an empty budget.
import { plainDecimal, readCaps } from '@/lib/life/money';

describe('plainDecimal — what String(Prisma.Decimal) really sends, written out exactly', () => {
  it.each([
    ['40', '40'], ['12.5', '12.5'], ['12.50', '12.5'], ['007', '7'],
    ['1e-8', '0.00000001'], ['1e-7', '0.0000001'], ['1.5e-7', '0.00000015'], ['2.5E+3', '2500'], ['1e2', '100'],
    ['1000000000.12345678', '1000000000.12345678'],
  ])('%s → %s', (raw, plain) => { expect(plainDecimal(raw)).toBe(plain); });
  it.each([[40], [null], [''], ['abc'], ['-1'], ['1,5'], ['.5'], ['1e'], ['Infinity'], ['0x10']])('%j → null', (raw) => {
    expect(plainDecimal(raw)).toBeNull();
  });
});

describe('readCaps — exactly a list of valid caps, or null', () => {
  const cap = (o: Record<string, unknown> = {}) => ({ category: 'ecommerce', cap_pi: '40', updated_at: '2026-10-01T00:00:00.000Z', ...o });
  it('a valid answer is unchanged (cap_pi as the plain decimal)', () => {
    expect(readCaps({ period: '2026-10', caps: [cap(), cap({ category: 'assets', cap_pi: '1e-8' })] })).toEqual([
      { category: 'ecommerce', cap_pi: '40', updated_at: '2026-10-01T00:00:00.000Z' },
      { category: 'assets', cap_pi: '0.00000001', updated_at: '2026-10-01T00:00:00.000Z' },
    ]);
  });
  it('a real [] is a valid empty budget', () => { expect(readCaps({ period: '2026-10', caps: [] })).toEqual([]); });
  it.each([
    ['caps missing', { period: '2026-10' }],
    ['caps null', { caps: null }],
    ['caps not an array', { caps: {} }],
    ['not an object at all', null],
    ['an item that is not an object', { caps: ['x'] }],
    ['no category', { caps: [cap({ category: undefined })] }],
    ['a category that is not a slug', { caps: [cap({ category: 'Ecommerce App' })] }],
    ['a duplicated category', { caps: [cap(), cap()] }],
    ['cap_pi a number, not a string', { caps: [cap({ cap_pi: 40 })] }],
    ['cap_pi not an amount', { caps: [cap({ cap_pi: 'forty' })] }],
    ['cap_pi zero', { caps: [cap({ cap_pi: '0' })] }],
    ['cap_pi with more than 8 decimals', { caps: [cap({ cap_pi: '1e-9' })] }],
    ['cap_pi beyond the service’s 12 integer digits', { caps: [cap({ cap_pi: '1e12' })] }],
    ['cap_pi missing', { caps: [cap({ cap_pi: undefined })] }],
  ])('%s → null', (_n, data) => { expect(readCaps(data)).toBeNull(); });
});
