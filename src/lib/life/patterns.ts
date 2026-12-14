// C2 · Life Patterns «after a conversation» — the comparison, pure (docs/C2_PATTERNS_DESIGN.md rev. 5.1, approved
// 30 Nov 2026). It reads the answer of GET /patterns/days (§3.1) and returns exactly one of the screen's states
// (§5). Nothing is fetched, stored or remembered here; the clock is an argument.
//
//   Groups (§4)   an answered day D is
//                   `after`     if a KNOWN summary day (kept_day) is D − 1;
//                   left out    otherwise, if an UNKNOWN-day summary (kept before D7) could have been kept on D − 1:
//                               its UTC day u ∈ {D − 2, D − 1, D} (every zone, UTC−12 … UTC+14, §4.1);
//                   `other`     otherwise.
//                 Several answers on one day are one day, its best answer (DONE > PARTLY > NOT_YET). The phone's
//                 current zone is NEVER used to read a past record.
//   The gate (§5) all of: 5 days in each group (C0) · the `after` days come from 5 different summary days ·
//                 the last answered day − the first ≥ 14 days · complete === true. Otherwise «not enough».
//   Unknown       anything that is not exactly the contract → `unknown`, which the screen shows as nothing.

import { makeObservation, canShow, isDayKey, PATTERN_MIN_DAYS_PER_GROUP, type Observation, type SourceRecord } from './observation';
import { shiftDay } from './step-week';

export const PATTERN_SPAN_DAYS = 14;
export const PATTERN_MIN_SUMMARY_DAYS = 5;

export type Answer = 'DONE' | 'PARTLY' | 'NOT_YET';
export interface PatternDaysResponse {
  complete: true;
  window_start: string;
  window_end: string;
  summaries: { id: string; kept_day: string | null; created_at: string | null }[];
  answered: { entry_id: string; day: string; answer: Answer }[];
}

/** What the comparison says, in data — the screen turns it into words. */
export interface PatternValue {
  after: { days: number; done: number };
  other: { days: number; done: number };
  /** Answered days left out because a summary's day is unknown (§4.1). Never enters the gate. */
  leftOut: number;
  /** The summary days that put a day in `after`, oldest first. */
  summaryDays: string[];
  /** Every counted day with its group and answer, oldest first — «How do we know this?». */
  days: { day: string; group: 'after' | 'other'; answer: Answer }[];
}

export type PatternState =
  | { state: 'off' }
  | { state: 'journey_off' }
  | { state: 'unknown' }
  | { state: 'not_enough'; leftOut: number }
  | { state: 'preliminary'; observation: Observation<PatternValue> };

const ANSWERS: readonly Answer[] = ['DONE', 'PARTLY', 'NOT_YET'];
const RANK: Record<Answer, number> = { DONE: 3, PARTLY: 2, NOT_YET: 1 };
const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => (Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / DAY;
/** An instant in UTC, written with `Z` (as the service writes it: `toISOString()`), and a real one — never an offset,
 *  so its first ten characters ARE its UTC day (owner review of #152). */
const isInstant = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v)
  && Number.isFinite(Date.parse(v)) && new Date(Date.parse(v)).toISOString().slice(0, 10) === v.slice(0, 10);
/** Exactly these keys — no more, no fewer (owner review of #152: a field the contract does not name is refused). */
const hasExactly = (o: object, keys: readonly string[]) => {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
};
const ROOT_KEYS = ['complete', 'window_start', 'window_end', 'summaries', 'answered'] as const;
const SUMMARY_KEYS = ['id', 'kept_day', 'created_at'] as const;
const ANSWER_KEYS = ['entry_id', 'day', 'answer'] as const;
/** The window is exactly 60 calendar dates, both ends included (§3.1). */
export const PATTERN_WINDOW_DAYS = 60;
const isId = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/**
 * The contract of §3.1, exactly — or null. Only `complete === true` (a boolean, not `"true"`, not 1) is read; the
 * window is exactly 60 dates; every instant is UTC with `Z`; and no object carries a field the contract does not
 * name (owner review of #152), at the root or in either list.
 */
export function parsePatternDays(raw: unknown): PatternDaysResponse | null {
  const d = raw as Partial<PatternDaysResponse> | null;
  if (!d || typeof d !== 'object' || Array.isArray(d) || !hasExactly(d, ROOT_KEYS) || d.complete !== true) return null;
  if (!isDayKey(d.window_start) || !isDayKey(d.window_end)) return null;
  if (daysBetween(d.window_start, d.window_end) !== PATTERN_WINDOW_DAYS - 1) return null;
  if (!Array.isArray(d.summaries) || !Array.isArray(d.answered)) return null;
  for (const s of d.summaries) {
    if (!s || typeof s !== 'object' || Array.isArray(s) || !hasExactly(s, SUMMARY_KEYS) || !isId(s.id)) return null;
    // Exactly one of the two: a known day, or (only then) the instant.
    if (s.kept_day !== null ? !(isDayKey(s.kept_day) && s.created_at === null) : !isInstant(s.created_at)) return null;
  }
  for (const a of d.answered) {
    if (!a || typeof a !== 'object' || Array.isArray(a) || !hasExactly(a, ANSWER_KEYS) || !isId(a.entry_id) || !isDayKey(a.day) || !(ANSWERS as readonly string[]).includes(a.answer)) return null;
  }
  return d as PatternDaysResponse;
}

/** The comparison from a parsed answer. `now` dates the observation (C0); it never decides a group. */
export function patternState(data: PatternDaysResponse, now: Date): PatternState {
  // 1. One day, its best answer — only days inside the server's window (the phone never cuts it again).
  const best = new Map<string, { answer: Answer; entry: string }>();
  for (const a of data.answered) {
    if (a.day < data.window_start || a.day > data.window_end) continue;
    const had = best.get(a.day);
    if (!had || RANK[a.answer] > RANK[had.answer] || (RANK[a.answer] === RANK[had.answer] && a.entry_id < had.entry)) {
      best.set(a.day, { answer: a.answer, entry: a.entry_id });
    }
  }
  // 2. Summary days: known days as they are; unknown-day summaries by their UTC day only.
  const known = new Set(data.summaries.filter((s) => s.kept_day !== null).map((s) => s.kept_day as string));
  const unknownU = new Set(data.summaries.filter((s) => s.kept_day === null).map((s) => (s.created_at as string).slice(0, 10)));
  // Note: created_at is an ISO instant in UTC, so its first 10 characters are its UTC day.

  // 3. Groups.
  const days: PatternValue['days'] = [];
  const records: SourceRecord[] = [];
  const summaryDays = new Set<string>();
  let leftOut = 0;
  for (const day of [...best.keys()].sort()) {
    const { answer, entry } = best.get(day)!;
    const before = shiftDay(day, -1);
    let group: 'after' | 'other';
    if (known.has(before)) { group = 'after'; summaryDays.add(before); }
    else if (unknownU.has(shiftDay(day, -2)) || unknownU.has(before) || unknownU.has(day)) { leftOut += 1; continue; }
    else group = 'other';
    days.push({ day, group, answer });
    records.push({ kind: 'step_day', id: entry, day, group });
  }

  const count = (g: 'after' | 'other') => {
    const of = days.filter((d) => d.group === g);
    return { days: of.length, done: of.filter((d) => d.answer === 'DONE').length };
  };
  const after = count('after'), other = count('other');
  if (days.length === 0) return { state: 'not_enough', leftOut };

  // 4. The gate — C0's floor, then C2's own conditions. Each is necessary; none alone is sufficient.
  const span = daysBetween(days[0]!.day, days[days.length - 1]!.day);
  const passes = after.days >= PATTERN_MIN_DAYS_PER_GROUP && other.days >= PATTERN_MIN_DAYS_PER_GROUP
    && summaryDays.size >= PATTERN_MIN_SUMMARY_DAYS && span >= PATTERN_SPAN_DAYS;
  if (!passes) return { state: 'not_enough', leftOut };

  const observation = makeObservation<PatternValue>({
    kind: 'pattern', method: 'after_conversation', source_records: records,
    period: { from: days[0]!.day, to: days[days.length - 1]!.day },
    value: { after, other, leftOut, summaryDays: [...summaryDays].sort(), days },
    now,
  });
  // C0 decides whether it may be shown, from the records alone (through canShow, C0's one reader of it); it
  // must agree with the gate's floor.
  if (!canShow(observation, now)) return { state: 'not_enough', leftOut };
  return { state: 'preliminary', observation };
}
