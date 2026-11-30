/**
 * C2 · Life Patterns — the comparison, pure (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §3.1, §4, §4.1, §5, §6, §10). The
 * contract read exactly; the groups from the records (same-day summary, several answers on a day, no summary,
 * «partly», the window's edges); a summary's UNKNOWN day leaves out u, u + 1, u + 2 and never u + 3, and a known
 * `after` wins; the phone's zone is never used; the gate — each condition failing alone; the observation through C0.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { parsePatternDays, patternState, PATTERN_SPAN_DAYS, PATTERN_MIN_SUMMARY_DAYS, type PatternDaysResponse, type Answer } from '@/lib/life/patterns';
import { canShow } from '@/lib/life/observation';
import { shiftDay } from '@/lib/life/step-week';

const NOW = new Date('2026-11-30T12:00:00Z');
const WIN = { window_start: '2026-10-02', window_end: '2026-11-30' };
type S = PatternDaysResponse['summaries'][number];
type A = PatternDaysResponse['answered'][number];
const known = (day: string, id = `k-${day}`): S => ({ id, kept_day: day, created_at: null });
const unknown = (instant: string, id = `u-${instant}`): S => ({ id, kept_day: null, created_at: instant });
const ans = (day: string, answer: Answer = 'DONE', entry = 'e1'): A => ({ entry_id: entry, day, answer });
const resp = (summaries: S[], answered: A[]): PatternDaysResponse => ({ complete: true, ...WIN, summaries, answered });

/** A comparison that passes every condition: 5 summaries on 1, 4, 7, 10, 13 Nov → `after` 2, 5, 8, 11, 14 Nov; and
 *  5 `other` days 16 → 20 Nov. Span 2 → 20 Nov = 18 days. */
const passing = () => {
  const sums = ['2026-11-01', '2026-11-04', '2026-11-07', '2026-11-10', '2026-11-13'].map((d) => known(d));
  const after = sums.map((s, i) => ans(shiftDay(s.kept_day!, 1), i < 4 ? 'DONE' : 'PARTLY'));
  const other = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'].map((d, i) => ans(d, i < 2 ? 'DONE' : 'NOT_YET'));
  return { sums, after, other };
};

describe('§3.1 — the contract, exactly; anything else is unknown', () => {
  it('a valid answer is read: a 60-date window, UTC instants with Z (with or without milliseconds), exact keys', () => {
    expect(parsePatternDays(resp([known('2026-11-01'), unknown('2026-10-15T09:30:00.000Z'), unknown('2026-10-16T09:30:00Z', 'u2')], [ans('2026-11-02')]))).not.toBeNull();
    expect(parsePatternDays({ ...resp([], []), window_start: '2026-10-02', window_end: '2026-11-30' })).not.toBeNull();
  });

  it.each([
    ['complete false', { ...resp([], []), complete: false }],
    ['complete "true"', { ...resp([], []), complete: 'true' }],
    ['complete 1', { ...resp([], []), complete: 1 }],
    ['complete missing', { window_start: WIN.window_start, window_end: WIN.window_end, summaries: [], answered: [] }],
    ['window reversed', { ...resp([], []), window_start: '2026-11-30', window_end: '2026-10-02' }],
    // Owner review of #152: the window is exactly 60 dates; instants are UTC with Z; no field the contract does not name.
    ['a window of 59 dates', { ...resp([], []), window_start: '2026-10-03' }],
    ['a window of 61 dates', { ...resp([], []), window_start: '2026-10-01' }],
    ['an instant with an offset that crosses UTC midnight (+03:00)', resp([unknown('2026-11-10T01:30:00.000+03:00')], [])],
    ['an instant with an offset on the same UTC day (+03:00) — refused for its form, not its day', resp([unknown('2026-11-10T12:00:00.000+03:00')], [])],
    ['an instant with no zone at all', resp([unknown('2026-11-10T12:00:00.000')], [])],
    ['an instant that is not a real time (25:00Z)', resp([unknown('2026-11-10T25:00:00.000Z')], [])],
    ['a date-only instant', resp([unknown('2026-11-10')], [])],
    ['an extra field at the root', { ...resp([], []), total: 3 }],
    ['an extra field in a summary (text)', resp([{ ...known('2026-11-01'), problem: 'secret' } as never], [])],
    ['an extra field in an answer', resp([], [{ ...ans('2026-11-02'), step: 'walk' } as never])],
    ['a summary missing a field', resp([{ id: 'x', kept_day: '2026-11-01' } as never], [])],
    ['an answer that is a list', resp([], [['e', '2026-11-02', 'DONE'] as never])],
    ['a window day that is not a date', { ...resp([], []), window_end: '2026-13-01' }],
    ['summaries not a list', { ...resp([], []), summaries: null }],
    ['a summary with both a day and an instant', resp([{ id: 'x', kept_day: '2026-11-01', created_at: '2026-11-01T10:00:00.000Z' }], [])],
    ['a summary with neither', resp([{ id: 'x', kept_day: null, created_at: null }], [])],
    ['a summary with an empty id', resp([{ id: ' ', kept_day: '2026-11-01', created_at: null }], [])],
    ['an unreadable instant', resp([{ id: 'x', kept_day: null, created_at: 'yesterday' }], [])],
    ['an answer of another kind', resp([], [{ entry_id: 'e', day: '2026-11-02', answer: 'MAYBE' as never }])],
    ['an answer day that is not a date', resp([], [{ entry_id: 'e', day: '2/11/2026', answer: 'DONE' }])],
    ['null', null], ['a string', 'ok'],
  ])('%s → null', (_n, raw) => {
    expect(parsePatternDays(raw)).toBeNull();
  });
});

describe('§4 — the groups, from the records', () => {
  it('a summary and an answer on the SAME day: that day is `other` (it is not the day after)', () => {
    const s = patternState(resp([known('2026-11-10')], [ans('2026-11-10'), ans('2026-11-11')]), NOW);
    expect(s.state).toBe('not_enough');
    const { sums, after, other } = passing();
    const st = patternState(resp(sums, [...after, ...other, ans('2026-11-13', 'DONE', 'e9')]), NOW);
    if (st.state !== 'preliminary') throw new Error(st.state);
    expect(st.observation.value.days.find((d) => d.day === '2026-11-13')).toEqual({ day: '2026-11-13', group: 'other', answer: 'DONE' });
  });

  it('several answers on one day are ONE day, with its best answer', () => {
    const { sums, after, other } = passing();
    const st = patternState(resp(sums, [...after, ...other, ans('2026-11-16', 'DONE', 'e2'), ans('2026-11-16', 'PARTLY', 'e3')]), NOW);
    if (st.state !== 'preliminary') throw new Error(st.state);
    expect(st.observation.value.other).toEqual({ days: 5, done: 2 });          // 16 Nov was DONE already; still one day
    const st2 = patternState(resp(sums, [...after, ...other.map((a) => ({ ...a, answer: 'NOT_YET' as Answer })), ans('2026-11-18', 'PARTLY', 'e2')]), NOW);
    if (st2.state !== 'preliminary') throw new Error(st2.state);
    expect(st2.observation.value.days.find((d) => d.day === '2026-11-18')!.answer).toBe('PARTLY');
  });

  it('«partly» stays in its group and is not «did it»; the counts are counts, nothing else', () => {
    const { sums, after, other } = passing();
    const st = patternState(resp(sums, [...after, ...other]), NOW);
    if (st.state !== 'preliminary') throw new Error(st.state);
    expect(st.observation.value.after).toEqual({ days: 5, done: 4 });
    expect(st.observation.value.other).toEqual({ days: 5, done: 2 });
    expect(JSON.stringify(st.observation.value)).not.toMatch(/percent|ratio|rate/i);
  });

  it('no summary at all → everything `other` → not enough', () => {
    const days = Array.from({ length: 20 }, (_, i) => ans(shiftDay('2026-11-01', i)));
    expect(patternState(resp([], days), NOW)).toEqual({ state: 'not_enough', leftOut: 0 });
  });

  it('an answer outside the window (the server\'s, never re-cut by the phone) is not counted, nor in the span', () => {
    const { sums, after, other } = passing();
    const base = patternState(resp(sums, [...after, ...other]), NOW);
    const withOutside = patternState(resp(sums, [...after, ...other, ans('2026-10-01'), ans('2026-12-01')]), NOW);
    if (base.state !== 'preliminary' || withOutside.state !== 'preliminary') throw new Error('states');
    expect(withOutside.observation.value).toEqual(base.observation.value);
    expect(withOutside.observation.period).toEqual({ from: '2026-11-02', to: '2026-11-20' });
  });

  it('a summary on the day BEFORE the window makes the window\'s first day an `after` day', () => {
    const st = patternState(resp([known('2026-10-01')], [ans('2026-10-02')]), NOW);
    expect(st.state).toBe('not_enough');
    const { sums, after, other } = passing();
    const st2 = patternState(resp([...sums, known('2026-10-01')], [...after, ...other, ans('2026-10-02')]), NOW);
    if (st2.state !== 'preliminary') throw new Error(st2.state);
    expect(st2.observation.value.days[0]).toEqual({ day: '2026-10-02', group: 'after', answer: 'DONE' });
  });
});

describe('§4.1 — a summary\'s unknown day is never guessed', () => {
  const tz = process.env.TZ;
  afterEach(() => { process.env.TZ = tz; });

  it('an unknown-day summary with UTC day u leaves out u, u + 1, u + 2 — and not u + 3 — counted, never in a group', () => {
    const u = '2026-11-10';
    const st = patternState(resp([unknown(`${u}T12:00:00.000Z`)], ['2026-11-09', u, '2026-11-11', '2026-11-12', '2026-11-13'].map((d) => ans(d))), NOW);
    expect(st).toEqual({ state: 'not_enough', leftOut: 3 });
    const { sums, after, other } = passing();
    const st2 = patternState(resp([...sums, unknown('2026-11-17T12:00:00.000Z')], [...after, ...other]), NOW);
    if (st2.state === 'preliminary') throw new Error('17, 18, 19 Nov are left out: the other group has only 2 days');
    expect(st2).toEqual({ state: 'not_enough', leftOut: 3 });
  });

  it('a day a KNOWN summary already puts in `after` stays there, whatever the unknown one was', () => {
    const { sums, after, other } = passing();
    const st = patternState(resp([...sums, unknown('2026-11-01T12:00:00.000Z')], [...after, ...other]), NOW);
    if (st.state !== 'preliminary') throw new Error(st.state);
    expect(st.observation.value.days.find((d) => d.day === '2026-11-02')!.group).toBe('after');   // u, u+1 and u+2 = 1–3 Nov
    expect(st.observation.value.leftOut).toBe(0);
  });

  it('the days left out are shown and never enter the gate; the observation says how many', () => {
    const { sums, after, other } = passing();
    const extra = ['2026-11-25', '2026-11-26'].map((d) => ans(d));
    const st = patternState(resp([...sums, unknown('2026-11-25T03:00:00.000Z')], [...after, ...other, ...extra]), NOW);
    if (st.state !== 'preliminary') throw new Error(st.state);
    expect(st.observation.value.leftOut).toBe(2);
    expect(st.observation.period.to).toBe('2026-11-20');                     // the span ignores them
  });

  it('the phone\'s current zone changes nothing: the same answer gives the same result in UTC+3, UTC−8 and UTC+14', () => {
    const { sums, after, other } = passing();
    // 24 Nov 22:30Z is 25 Nov in UTC+3 and UTC+14, 24 Nov in UTC−8. The UTC day (24) leaves out 24–26 Nov, so
    // 27 Nov is counted. Reading the instant in the phone's zone would make it 25 and leave 27 Nov out in two zones.
    const data = resp([...sums, unknown('2026-11-24T22:30:00.000Z')], [...after, ...other, ans('2026-11-27')]);
    const results = ['Asia/Riyadh', 'America/Los_Angeles', 'Pacific/Kiritimati'].map((z) => {
      process.env.TZ = z;
      const st = patternState(data, NOW);
      return st.state === 'preliminary' ? st.observation.value : st;
    });
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
    expect((results[0] as { leftOut: number }).leftOut).toBe(0);
    expect((results[0] as { days: { day: string }[] }).days.map((d) => d.day)).toContain('2026-11-27');
  });
});

describe('§5 — the gate: each condition is necessary; none alone is sufficient', () => {
  it('all four hold → preliminary, through C0 (canShow), labelled with its period and review date', () => {
    const { sums, after, other } = passing();
    const st = patternState(resp(sums, [...after, ...other]), NOW);
    if (st.state !== 'preliminary') throw new Error(st.state);
    expect(canShow(st.observation, NOW)).toBe(true);
    expect(st.observation.method).toBe('after_conversation');
    expect(st.observation.group_days).toEqual({ after: 5, other: 5 });
    expect(st.observation.period).toEqual({ from: '2026-11-02', to: '2026-11-20' });
    expect(st.observation.review_at).toBe(new Date(NOW.getTime() + 7 * 86_400_000).toISOString());
    expect(st.observation.value.summaryDays).toEqual(sums.map((s) => s.kept_day));
  });

  it('4 `after` days → not enough', () => {
    const { sums, after, other } = passing();
    expect(patternState(resp(sums.slice(0, 4), [...after.slice(0, 4), ...other]), NOW).state).toBe('not_enough');
  });

  it('4 `other` days → not enough', () => {
    const { sums, after, other } = passing();
    expect(patternState(resp(sums, [...after, ...other.slice(0, 4)]), NOW).state).toBe('not_enough');
  });

  it('`after` days always come from as many different summary days (each summary day gives at most one)', () => {
    const { sums, after, other } = passing();
    const st = patternState(resp([...sums, known('2026-11-01', 'dup')], [...after, ...other]), NOW);   // two summaries on one day
    if (st.state !== 'preliminary') throw new Error(st.state);
    expect(st.observation.value.summaryDays).toHaveLength(st.observation.value.after.days);
    expect(PATTERN_MIN_SUMMARY_DAYS).toBe(5);
  });

  it('the span: a difference of 13 days → not enough; 14 → holds', () => {
    // after: 2, 3, 4, 5, 6 Nov (summaries 1–5 Nov); other: 8, 9, 10, 11 Nov and one last day.
    const sums = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'].map((d) => known(d));
    const after = sums.map((s) => ans(shiftDay(s.kept_day!, 1)));
    const other = ['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'].map((d) => ans(d));
    expect(patternState(resp(sums, [...after, ...other, ans('2026-11-15')]), NOW).state).toBe('not_enough');   // 2 → 15 Nov = 13
    expect(patternState(resp(sums, [...after, ...other, ans('2026-11-16')]), NOW).state).toBe('preliminary');  // 2 → 16 Nov = 14
    expect(PATTERN_SPAN_DAYS).toBe(14);
  });

  it('nothing counted → not enough (never a result, never an error)', () => {
    expect(patternState(resp([], []), NOW)).toEqual({ state: 'not_enough', leftOut: 0 });
  });
});
