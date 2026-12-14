/**
 * L1 — budget + cash flow (C-106 §10 Phase 1). The pure half: period bounds,
 * exact π sums, and the composition rule that keeps "unknown" from reading as 0.
 *
 * Life OWNS the caps (identity-service, L1 backend). It does NOT own what was
 * spent or received: payment truth is tec-payment-service's, payouts are
 * tec-commerce-service's. The BFF reads both with the person's own session and
 * these helpers put them beside the caps — presented, never re-derived into a
 * Life table (C-106 §4, the Activity-timeline rule).
 *
 * Amounts are strings end to end. Sums use integer micro-units (1e8 per π, the
 * DECIMAL(20,8) the platform stores), never floats: 0.1 + 0.2 is a number that
 * a person checks against their wallet.
 */

export const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;

export const currentPeriod = (now: Date = new Date()): string =>
  `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

/** `[from, to)` of a UTC month, as ISO strings for the payment history query. */
export function periodBounds(period: string): { from: string; to: string } {
  const y = Number(period.slice(0, 4));
  const m = Number(period.slice(5, 7));
  const from = new Date(Date.UTC(y, m - 1, 1));
  const to   = new Date(Date.UTC(y, m, 1));
  return { from: from.toISOString(), to: to.toISOString() };
}

const SCALE = 100_000_000n;

/** A decimal string → micro-π, or null when it is not an exact amount. */
export function toMicro(raw: unknown): bigint | null {
  const s = typeof raw === 'number' ? (Number.isFinite(raw) ? String(raw) : '') : typeof raw === 'string' ? raw.trim() : '';
  const m = /^(\d+)(?:\.(\d{1,8}))?$/.exec(s);
  if (!m) return null;
  return BigInt(m[1] ?? '0') * SCALE + BigInt((m[2] ?? '').padEnd(8, '0'));
}

/** micro-π → the shortest exact decimal string ("12.5", "0.00000001", "40"). */
export function fromMicro(v: bigint): string {
  const whole = v / SCALE;
  const frac  = (v % SCALE).toString().padStart(8, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export interface PaymentRow { amount?: unknown; status?: unknown; source?: unknown; created_at?: unknown }

/**
 * Completed payments summed by the app they were for. A row whose amount is not
 * an exact decimal, or whose status is not `completed`, is skipped — and counted,
 * so the caller can say the sum is not the whole story (E1).
 */
export function spentBySource(rows: PaymentRow[]): { by_source: Record<string, string>; total: string; skipped: number } {
  const acc = new Map<string, bigint>();
  let total = 0n;
  let skipped = 0;
  for (const r of rows) {
    if (r.status !== 'completed') { skipped += 1; continue; }
    const v = toMicro(r.amount);
    if (v === null) { skipped += 1; continue; }
    const key = typeof r.source === 'string' && r.source ? r.source : 'other';
    acc.set(key, (acc.get(key) ?? 0n) + v);
    total += v;
  }
  return {
    by_source: Object.fromEntries([...acc.entries()].map(([k, v]) => [k, fromMicro(v)])),
    total:     fromMicro(total),
    skipped,
  };
}

export interface CapRow { category: string; cap_pi: string; updated_at?: string }

export interface BudgetLine {
  category: string;
  cap_pi:   string;
  /** Spent this period against this cap, or null when the owning service could not be read. */
  spent_pi: string | null;
  /** 0–100, or null when spent is unknown. Capped at 100 for the bar; `over` says if it went past. */
  pct:      number | null;
  over:     boolean | null;
}

/**
 * The composition rule. `spent` is the owning service's answer or `null` when
 * it could not be read in full; a null never becomes a 0 on any line.
 */
export function composeBudget(
  caps: CapRow[],
  spent: { by_source: Record<string, string> } | null,
): { lines: BudgetLine[]; unallocated: { source: string; spent_pi: string }[] } {
  const lines: BudgetLine[] = caps.map((c) => {
    if (!spent) return { category: c.category, cap_pi: c.cap_pi, spent_pi: null, pct: null, over: null };
    const s   = spent.by_source[c.category] ?? '0';
    const cap = toMicro(c.cap_pi) ?? 0n;
    const sp  = toMicro(s) ?? 0n;
    const pct = cap > 0n ? Number((sp * 10_000n) / cap) / 100 : 0;
    return { category: c.category, cap_pi: c.cap_pi, spent_pi: s, pct: Math.min(100, pct), over: sp > cap };
  });
  const capped = new Set(caps.map((c) => c.category));
  const unallocated = spent
    ? Object.entries(spent.by_source).filter(([k]) => !capped.has(k)).map(([source, spent_pi]) => ({ source, spent_pi }))
    : [];
  return { lines, unallocated };
}

export interface CashflowSide { total: string; lines: { label: string; amount_pi: string; at: string | null }[] }

/** In − out, only when BOTH sides are known; otherwise null — no net on a guess. */
export function netOf(inn: CashflowSide | null, out: CashflowSide | null): string | null {
  if (!inn || !out) return null;
  const a = toMicro(inn.total); const b = toMicro(out.total);
  if (a === null || b === null) return null;
  const d = a - b;
  return d < 0n ? `-${fromMicro(-d)}` : fromMicro(d);
}

/** Payouts SENT to this person inside the period (commerce-service `payouts/mine`). */
export function payoutsIn(rows: { status?: unknown; amount?: unknown; sent_at?: unknown; created_at?: unknown; source?: unknown }[], period: string): CashflowSide {
  const { from, to } = periodBounds(period);
  const lines: CashflowSide['lines'] = [];
  let total = 0n;
  for (const r of rows) {
    if (r.status !== 'SENT') continue;
    const at = typeof r.sent_at === 'string' ? r.sent_at : typeof r.created_at === 'string' ? r.created_at : null;
    if (!at || at < from || at >= to) continue;
    const v = toMicro(r.amount);
    if (v === null) continue;
    total += v;
    lines.push({ label: r.source === 'asset_listing' ? 'assets' : 'commerce', amount_pi: fromMicro(v), at });
  }
  return { total: fromMicro(total), lines };
}

/** Completed payments inside the period, as the out side. */
export function paymentsOut(rows: PaymentRow[]): CashflowSide {
  const lines: CashflowSide['lines'] = [];
  let total = 0n;
  for (const r of rows) {
    if (r.status !== 'completed') continue;
    const v = toMicro(r.amount);
    if (v === null) continue;
    total += v;
    lines.push({
      label:     typeof r.source === 'string' && r.source ? r.source : 'other',
      amount_pi: fromMicro(v),
      at:        typeof r.created_at === 'string' ? r.created_at : null,
    });
  }
  return { total: fromMicro(total), lines };
}

// ── Reading an owning service's answer COMPLETELY (owner review of Tec-Life #136) ────────────────────────
//
// A figure is complete only when the answer it came from is the expected shape AND every row in it was
// counted. Anything else is not a smaller number — it is an unknown, and the routes say so:
//   'partial'      the service said there is more (hasNext === true) or its own page limit was reached;
//   UNREADABLE     the answer is not the expected shape (no list, no explicit hasNext), or a row in it could
//                  not be counted (a status that should not be there, an amount that is not exact, no date).
// Missing is never 0: `payments ?? []` turned a broken answer into "spent nothing", complete.

/** The status a side carries when the owning service's answer cannot be counted fully. */
export const UNREADABLE = 502;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export type HistoryRead = { kind: 'complete'; rows: PaymentRow[] } | { kind: 'partial' } | { kind: 'unreadable' };

/**
 * payment-service `GET /payment/history` → `{ payments: [...], pagination: { hasNext } }`. Complete only when
 * `payments` is a list of objects and `pagination.hasNext` is EXPLICITLY false.
 */
export function readPaymentHistory(data: unknown): HistoryRead {
  if (!isObj(data) || !Array.isArray(data.payments) || !data.payments.every(isObj)) return { kind: 'unreadable' };
  const p = data.pagination;
  if (!isObj(p) || typeof p.hasNext !== 'boolean') return { kind: 'unreadable' };
  if (p.hasNext) return { kind: 'partial' };
  return { kind: 'complete', rows: data.payments as PaymentRow[] };
}

/** Completed payments as the out side, with the rows that could not be counted. */
export function paymentsOutCounted(rows: PaymentRow[]): { side: CashflowSide; skipped: number } {
  let skipped = 0;
  for (const r of rows) if (r.status !== 'completed' || toMicro(r.amount) === null) skipped += 1;
  return { side: paymentsOut(rows), skipped };
}

export interface PayoutRow { status?: unknown; amount?: unknown; sent_at?: unknown; created_at?: unknown; source?: unknown }

/** commerce-service `payouts/mine` returns at most this many (payout.service.ts `listMine`). */
export const PAYOUTS_READ_CAP = 200;

/**
 * The one timestamp shape accepted for a payout (owner review of #137). commerce-service returns Prisma rows
 * as they are, with no serializer of its own, so a DateTime reaches JSON through Date.prototype.toISOString():
 * `2026-10-02T10:00:00.000Z`. Accepted: that ISO 8601 form — date, `T`, time to the second, optional
 * fraction (1–3 digits), and `Z` or an explicit `±HH:MM` offset. NOT accepted, though Date.parse takes them:
 * `Oct 2 2026`, `2026-10-02` (no time), `2026-10-02 10:00:00` (no T), `2026-02-30T…` (rolled to 2 March),
 * `…T24:00:00Z`, a leap second, an offset beyond ±14:00 or with minutes ≥ 60.
 */
const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;

/** A real instant in the accepted shape, normalized to UTC ISO — or null when the value is not one. */
export function isoInstant(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = ISO_INSTANT.exec(v);
  if (!m) return null;
  const [y, mo, d, h, mi, sec] = [m[1], m[2], m[3], m[4], m[5], m[6]].map(Number) as [number, number, number, number, number, number];
  const ms = m[7] ? Number(m[7].padEnd(3, '0')) : 0;
  if (h > 23 || mi > 59 || sec > 59) return null;
  // The calendar date must be the one written: Date.UTC rolls 30 February into March; refuse it instead.
  const local = Date.UTC(y, mo - 1, d, h, mi, sec, ms);
  const back = new Date(local);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  let offsetMin = 0;
  if (m[8] !== 'Z') {
    const oh = Number(m[10]); const om = Number(m[11]);
    if (om > 59 || oh * 60 + om > 14 * 60) return null;
    offsetMin = (m[9] === '-' ? -1 : 1) * (oh * 60 + om);
  }
  return new Date(local - offsetMin * 60_000).toISOString();
}

/**
 * commerce-service `GET /commerce/payouts/mine` → `{ payouts: [...] }`. Verified in commerce `listMine`
 * (owner review of #137): the rows are the newest 200 by `created_at` (`orderBy: { created_at: 'desc' },
 * take: 200`), while the month's in side counts a payout by `sent_at` (falling back to `created_at`).
 * The two dates differ — a payout created before the month can be sent inside it — so a list cut by creation
 * date proves NOTHING about what was sent in the month. At the cap the side is therefore 'partial', always:
 * completeness cannot be proven within this contract.
 *
 * Below the cap it is complete only when every SENT payout has an exact amount and a REAL date (`sent_at`,
 * or `created_at` when there is no `sent_at`): an unreadable date is refused, never dropped from the total.
 * Dates are passed on normalized to ISO, so the month comparison is on real instants, not on text.
 */
export function readPayoutsIn(data: unknown, period: string):
  { kind: 'complete'; side: CashflowSide } | { kind: 'partial' } | { kind: 'unreadable' } {
  if (!isObj(data) || !Array.isArray(data.payouts) || !data.payouts.every(isObj)) return { kind: 'unreadable' };
  const rows = data.payouts as PayoutRow[];
  if (rows.length >= PAYOUTS_READ_CAP) return { kind: 'partial' };
  const sent: PayoutRow[] = [];
  for (const r of rows) {
    if (r.status !== 'SENT') continue;
    if (toMicro(r.amount) === null) return { kind: 'unreadable' };
    // The date payoutsIn will use: sent_at when present (it must then be real), else created_at.
    const hasSent = r.sent_at !== undefined && r.sent_at !== null;
    const at = hasSent ? isoInstant(r.sent_at) : isoInstant(r.created_at);
    if (at === null) return { kind: 'unreadable' };
    sent.push({ ...r, sent_at: at, created_at: at });
  }
  return { kind: 'complete', side: payoutsIn(sent, period) };
}

// ── The caps, read strictly (owner review of Tec-Life #136) ──────────────────────────────────────────────
//
// tec-life-service `GET /life/budget` → `{ period, caps: [{ category, cap_pi, updated_at }] }`, with
// `cap_pi: String(r.cap_pi)` on a Prisma Decimal. A Decimal prints small values in exponent form — verified
// with Prisma's own Decimal: 0.00000001 → "1e-8", 0.0000001 → "1e-7" — so that form is what the service
// really sends for a tiny cap, and it is accepted and written out as the exact plain decimal.
// Anything else is not an empty budget: a missing or malformed list, or one bad item, is UNREADABLE.

/** A plain or exponent-form decimal string, written as the exact plain decimal; null when it is not one. */
export function plainDecimal(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const m = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d{1,3}))?$/.exec(raw.trim());
  if (!m) return null;
  const int = m[1]!; const frac = m[2] ?? ''; const exp = Number(m[3] ?? '0');
  // Shift the point by the exponent on the digit string itself: no floating point anywhere.
  const digits = int + frac;
  const point = int.length + exp;
  const whole = point <= 0 ? '0' : point >= digits.length ? digits + '0'.repeat(point - digits.length) : digits.slice(0, point);
  const part = point <= 0 ? '0'.repeat(-point) + digits : point >= digits.length ? '' : digits.slice(point);
  const w = whole.replace(/^0+(?=\d)/, ''); const f = part.replace(/0+$/, '');
  return f ? `${w}.${f}` : w;
}

const CAP_CATEGORY = /^[a-z][a-z0-9_-]{0,31}$/;

/**
 * The caps from tec-life-service, or null when the answer is not exactly a list of valid caps: `caps` must be
 * an array (a real `[]` is a valid empty budget); each item an object with a slug `category` (no duplicates)
 * and a string `cap_pi` that is an exact, positive amount of π (≤ 8 decimals).
 */
export function readCaps(data: unknown): CapRow[] | null {
  if (!isObj(data) || !Array.isArray(data.caps)) return null;
  const out: CapRow[] = [];
  const seen = new Set<string>();
  for (const c of data.caps) {
    if (!isObj(c)) return null;
    if (typeof c.category !== 'string' || !CAP_CATEGORY.test(c.category) || seen.has(c.category)) return null;
    seen.add(c.category);
    const cap = plainDecimal(c.cap_pi);
    const micro = cap === null ? null : toMicro(cap);
    // The service's own limit: at most 12 integer digits (tec-life-service PI_CAP).
    if (micro === null || micro <= 0n || cap!.split('.')[0]!.length > 12) return null;
    out.push({ category: c.category, cap_pi: cap!, ...(typeof c.updated_at === 'string' ? { updated_at: c.updated_at } : {}) });
  }
  return out;
}
