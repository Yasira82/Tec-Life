// What Life reads from its BFF is checked once, where it is read (owner, 27 Nov 2026). A reader used to cast the
// answer to the type it hoped for (`as unknown as Budget`), and `{}` reached `budget.lines.length`, taking the whole
// app down. A wrong shape here is «not available» (null) or an empty list — never a half object a screen trusts.
import type { Budget, BudgetLine, Cashflow, CashflowSide } from './useLife';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
const status = (v: unknown): number | 'partial' | null => (v === 'partial' ? 'partial' : num(v));

/**
 * A list of objects; anything else is an empty list. Its items are NOT checked, so it hands back plain records
 * for a reader to check field by field. A typed list is `asListOf` with a parser for the item (owner review
 * of #128, 14 Dec 2026: `asList<Goal>` cast `[{}]` to a Goal and the screen read `goal.title` of nothing).
 */
export function asList(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter(isObj) : [];
}

/** A list whose every item is parsed; an item the parser refuses (null) is dropped, never passed on half-filled. */
export function asListOf<T>(v: unknown, parse: (item: Record<string, unknown>) => T | null): T[] {
  const out: T[] = [];
  for (const item of asList(v)) {
    const parsed = parse(item);
    if (parsed !== null) out.push(parsed);
  }
  return out;
}

// Field readers for the item parsers next to each type (useLife.ts). A nullable field that is absent reads as null;
// a field that is there with the wrong type makes the item unreadable.
export { isObj };
/** string | null for a nullable text field: absent or null → null; any other non-string → undefined (wrong shape). */
export const optStr = (v: unknown): string | null | undefined => (v === undefined || v === null ? null : typeof v === 'string' ? v : undefined);
/** number | null for a nullable number field, the same way. */
export const optNum = (v: unknown): number | null | undefined => (v === undefined || v === null ? null : num(v) ?? undefined);
/** One of a closed set of words, or null. */
export const oneOf = <T extends string>(set: readonly T[], v: unknown): T | null => (typeof v === 'string' && (set as readonly string[]).includes(v) ? (v as T) : null);

export function asBudget(v: unknown): Budget | null {
  if (!isObj(v) || typeof v.period !== 'string' || !Array.isArray(v.lines)) return null;
  const lines: BudgetLine[] = asList(v.lines)
    .filter((l) => typeof l.category === 'string' && typeof l.cap_pi === 'string')
    .map((l) => ({ category: l.category as string, cap_pi: l.cap_pi as string, spent_pi: str(l.spent_pi), pct: num(l.pct), over: bool(l.over) }));
  const rawUnallocated = Array.isArray(v.unallocated) ? v.unallocated : [];
  const unallocated = asList(rawUnallocated)
    .filter((u) => typeof u.source === 'string' && typeof u.spent_pi === 'string')
    .map((u) => ({ source: u.source as string, spent_pi: u.spent_pi as string }));
  // A malformed unallocated item is not dropped quietly: the budget is unread, said with a retry (me-budget.test).
  if (unallocated.length !== rawUnallocated.length) return null;
  return { period: v.period, lines, unallocated, spent_total: str(v.spent_total), spent_status: status(v.spent_status) };
}

function asSide(v: unknown): CashflowSide | null | undefined {
  if (v === null || v === undefined) return null;
  if (!isObj(v) || typeof v.total !== 'string' || !Array.isArray(v.lines)) return undefined; // malformed
  return {
    total: v.total,
    lines: asList(v.lines).filter((l) => typeof l.label === 'string' && typeof l.amount_pi === 'string')
      .map((l) => ({ label: l.label as string, amount_pi: l.amount_pi as string, at: str(l.at) })),
  };
}

export function asCashflow(v: unknown): Cashflow | null {
  if (!isObj(v) || typeof v.period !== 'string') return null;
  const inSide = asSide(v.in); const outSide = asSide(v.out);
  if (inSide === undefined || outSide === undefined) return null;
  return { period: v.period, in: inSide, in_status: status(v.in_status), out: outSide, out_status: status(v.out_status), net: str(v.net) };
}
