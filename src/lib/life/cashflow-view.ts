// What the redesign's cash flow (A2, «My mirror › Month») may show, read strictly from the BFF's answer —
// the same discipline as the budget (budget-view.ts, owner review of #136).
//
// The BFF (/api/bff/life/cashflow) answers { period, in, in_status, out, out_status, net }:
//   a side is either complete — `side` an object AND its status exactly null —
//   or not — `side` null AND its status 'partial' (more rows than one read holds) or an HTTP status number.
// Anything else (a side with a status, a null side with no status, a total that is not the sum of its lines,
// one line of the wrong shape) makes the WHOLE answer unread: said, with a retry — never a half-trusted figure
// and never 0.
//
// The net is NOT taken from the answer: it is computed here from the two exact totals, and only when both
// sides are complete (C-47 §10 E1 — a net over a guess is a number somebody will act on).
import { toMicro, fromMicro } from './money';

export type SideStatus = 'partial' | 'unknown';

export interface CashflowViewSide {
  total: string;
  /** Summed per app (payments) or per source (payouts), largest first; exact decimals. */
  byApp: { app: string; amount: string }[];
}

export interface CashflowView {
  period: string;
  in: CashflowViewSide | null;
  inStatus: SideStatus | null;
  out: CashflowViewSide | null;
  outStatus: SideStatus | null;
  /** Only when both sides are complete. `sign` says which way, in words on screen — never by colour alone. */
  net: { sign: 'more_in' | 'more_out' | 'even'; amount: string } | null;
}

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const amount = (v: unknown): bigint | null => (typeof v === 'string' ? toMicro(v) : null);

/** One side, or undefined when it is not the expected shape. `null` = an honest «not complete». */
function readSide(side: unknown, status: unknown): { side: CashflowViewSide | null; status: SideStatus | null } | undefined {
  if (side === null) {
    if (status === 'partial') return { side: null, status: 'partial' };
    if (Number.isInteger(status) && (status as number) >= 100 && (status as number) <= 599) return { side: null, status: 'unknown' };
    return undefined;                                   // a missing side with no reason given
  }
  if (status !== null || !isObj(side) || !Array.isArray(side.lines)) return undefined;
  const total = amount(side.total);
  if (total === null) return undefined;
  const sums = new Map<string, bigint>();
  let sum = 0n;
  for (const l of side.lines) {
    if (!isObj(l) || typeof l.label !== 'string' || l.label === '' || l.label.length > 64) return undefined;
    const v = amount(l.amount_pi);
    if (v === null) return undefined;
    if (!(l.at === null || typeof l.at === 'string')) return undefined;
    sums.set(l.label, (sums.get(l.label) ?? 0n) + v);
    sum += v;
  }
  if (sum !== total) return undefined;                  // a total its own lines do not add up to
  const byApp = [...sums.entries()]
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : a[0].localeCompare(b[0])))
    .map(([app, v]) => ({ app, amount: fromMicro(v) }));
  return { side: { total: fromMicro(total), byApp }, status: null };
}

/** The answer as the screen may show it, or null when any part of it is not the expected shape. */
export function readCashflowView(raw: unknown): CashflowView | null {
  if (!isObj(raw)) return null;
  if (typeof raw.period !== 'string' || !PERIOD.test(raw.period)) return null;
  for (const k of ['in', 'in_status', 'out', 'out_status']) if (!has(raw, k)) return null;   // undefined is not null
  const inn = readSide(raw.in, raw.in_status);
  const out = readSide(raw.out, raw.out_status);
  if (!inn || !out) return null;

  let net: CashflowView['net'] = null;
  if (inn.side && out.side) {
    const d = toMicro(inn.side.total)! - toMicro(out.side.total)!;
    net = { sign: d > 0n ? 'more_in' : d < 0n ? 'more_out' : 'even', amount: fromMicro(d < 0n ? -d : d) };
  }
  return { period: raw.period, in: inn.side, inStatus: inn.status, out: out.side, outStatus: out.status, net };
}
