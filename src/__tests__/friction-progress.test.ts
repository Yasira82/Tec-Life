/**
 * C1-advanced — «progress stopped» (docs/C1_ADVANCED_DESIGN.md rev. 3, Design Approved). The rule alone, each
 * condition failing it; calendar days, never hours (13 → no, 14 → yes; midnight; a non-UTC zone); one state per goal;
 * the five-rule precedence on Today; and §5 — the two reads in step (a duplicate or empty id in EITHER raw list, a
 * goal created or deleted between them), each goal evaluated or not, the π contract exactly, and what an unknown
 * goal does to the screens: no state for it, and no goal rule at all on Today.
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  goalFriction, todayFriction, evaluateGoals, FRICTION_PRECEDENCE, PROGRESS_STOPPED_DAYS,
  type FrictionGoal, type GoalEval,
} from '@/lib/life/friction';
import { canShow } from '@/lib/life/observation';
import type { Journey, JourneyEntry } from '@/lib-client/life/journey';
import { localDayKey, shiftDay } from '@/lib/life/step-week';
import { frictionCopy, PROGRESS_COPY_LOCALES } from '@/lib/life/friction-copy';
import { LOCALES } from '@/lib/i18n/locales';

const NOW = new Date('2026-11-29T15:00:00');
const TODAY = localDayKey(NOW);
const ago = (n: number) => shiftDay(TODAY, -n);
/** An instant on a local calendar day, at a local hour. */
const at = (day: string, hm = '10:00') => new Date(`${day}T${hm}:00`).toISOString();
const goal = (id: string, o: Partial<FrictionGoal> = {}): FrictionGoal => ({
  id, title: `Goal ${id}`, description: '- [x] started', status: 'ACTIVE', created_at: at(ago(60)), updated_at: at(ago(40)),
  target_amount: null, progress: 0, ...o,
});
const rows = (m: Record<string, string | null>) => ({ goals: Object.entries(m).map(([goal_id, last_step_at]) => ({ goal_id, last_step_at })) });
const ev = (lastStepAt: string | null): GoalEval => ({ evaluated: true, lastStepAt });
const UNEV: GoalEval = { evaluated: false };

const stuckStep: JourneyEntry = {
  id: 's1', problem: 'p', understanding: 'u', step: 'Walk', step_outcome: null, created_at: at(ago(10)),
  days: [{ day: ago(2), answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }],
};
const J = (entries: JourneyEntry[]): Journey => ({ keeping: true, entries });

describe('the rule — each condition alone fails it', () => {
  it('ACTIVE, a logged step, π not reached, 14 calendar days → progress_stopped, a C0 Observation', () => {
    const f = goalFriction(goal('a'), NOW, ev(at(ago(14))))!;
    expect(f.method).toBe('progress_stopped');
    expect(f.kind).toBe('friction');
    expect(f.value).toMatchObject({ goalId: 'a', subject: 'Goal a', lastStepDay: ago(14), daysWithout: 14 });
    expect(f.source_records).toEqual([{ kind: 'goal', id: 'a', day: ago(14) }]);
    expect(f.review_at).toBe(new Date(NOW.getTime() + 7 * 86_400_000).toISOString());
    expect(canShow(f, NOW)).toBe(true);
    expect(PROGRESS_STOPPED_DAYS).toBe(14);
  });

  it('a goal not ACTIVE (DONE, ARCHIVED) → no', () => {
    for (const status of ['DONE', 'ARCHIVED']) expect(goalFriction(goal('a', { status }), NOW, ev(at(ago(30))))).toBeNull();
  });

  it('never progressed (last_step_at null) → not «stopped»; its lower rule decides', () => {
    expect(goalFriction(goal('a'), NOW, ev(null))).toBeNull();                       // a ticked step: nothing
    expect(goalFriction(goal('a', { description: null }), NOW, ev(null))?.method).toBe('no_steps');
  });

  it('a π target reached → no; not reached, or no target (null) → yes', () => {
    const old = ev(at(ago(20)));
    expect(goalFriction(goal('a', { target_amount: 100, progress: 100 }), NOW, old)).toBeNull();
    expect(goalFriction(goal('a', { target_amount: 100, progress: 150 }), NOW, old)).toBeNull();
    expect(goalFriction(goal('a', { target_amount: 100, progress: 99.5 }), NOW, old)?.method).toBe('progress_stopped');
    expect(goalFriction(goal('a', { target_amount: null, progress: 7 }), NOW, old)?.method).toBe('progress_stopped');
  });

  it('an unevaluated goal → no state at all, not even a lower one', () => {
    expect(goalFriction(goal('a', { description: null }), NOW, UNEV)).toBeNull();
    expect(goalFriction(goal('a', { description: null }), NOW, undefined)).toBeNull();
  });
});

describe('calendar days, never hours', () => {
  it('13 days → no; 14 → yes', () => {
    expect(goalFriction(goal('a'), NOW, ev(at(ago(13), '00:01')))).toBeNull();
    expect(goalFriction(goal('a'), NOW, ev(at(ago(14), '23:59')))?.value.daysWithout).toBe(14);
  });

  it('a step at 23:59 and «now» at 00:01 the next day are one calendar day apart', () => {
    const last = at(ago(13), '23:59');
    const justAfterMidnight = new Date(`${shiftDay(TODAY, 1)}T00:01:00`);   // 13 days + 2 minutes later in hours
    expect(goalFriction(goal('a'), NOW, ev(last))).toBeNull();
    expect(goalFriction(goal('a'), justAfterMidnight, ev(last))?.value.daysWithout).toBe(14);
  });

  describe('in a non-UTC zone (UTC+3)', () => {
    const saved = process.env.TZ;
    afterEach(() => { process.env.TZ = saved; });
    it('a step logged at 22:30Z is the NEXT local day, and the count uses that day', () => {
      process.env.TZ = 'Asia/Riyadh';
      const now = new Date('2026-11-29T12:00:00+03:00');
      // 2026-11-14T22:30Z = 15 Nov 01:30 in Riyadh: 14 days to 29 Nov locally (15 if the UTC day were used).
      const f = goalFriction(goal('a'), now, ev('2026-11-14T22:30:00Z'))!;
      expect(f.value.lastStepDay).toBe('2026-11-15');
      expect(f.value.daysWithout).toBe(14);
      // 2026-11-15T22:30Z = 16 Nov locally: 13 days → no (the UTC day would have made it 14).
      expect(goalFriction(goal('a'), now, ev('2026-11-15T22:30:00Z'))).toBeNull();
    });
  });
});

describe('one state per goal, and the precedence', () => {
  it('for the same goal, progress_stopped comes before steps_none_ticked and no_steps', () => {
    const old = ev(at(ago(20)));
    expect(goalFriction(goal('a', { description: null }), NOW, old)?.method).toBe('progress_stopped');
    expect(goalFriction(goal('a', { description: '- [ ] one' }), NOW, old)?.method).toBe('progress_stopped');
    // Below 14 days the lower rule is the goal's one state.
    expect(goalFriction(goal('a', { description: '- [ ] one' }), NOW, ev(at(ago(3))))?.method).toBe('steps_none_ticked');
  });

  it('the five rules, in this order', () => {
    expect(FRICTION_PRECEDENCE).toEqual(['not_yet_3_in_a_row', 'measure_without_followup', 'progress_stopped', 'steps_none_ticked', 'no_steps']);
  });

  it('Today: a journey rule beats it; it beats a lower rule on an OLDER goal; between two stopped goals the oldest first', () => {
    const older = goal('old', { description: null, created_at: at(ago(90)) });       // no_steps
    const stopped = goal('stop', { created_at: at(ago(50)) });
    const stopped2 = goal('stop2', { created_at: at(ago(70)) });
    const evals = new Map([['old', ev(null)], ['stop', ev(at(ago(20)))], ['stop2', ev(at(ago(15)))]]);
    expect(todayFriction([older, stopped, stopped2], J([stuckStep]), NOW, evals)?.method).toBe('not_yet_3_in_a_row');
    const f = todayFriction([older, stopped, stopped2], J([]), NOW, evals)!;
    expect(f.method).toBe('progress_stopped');
    expect(f.value.goalId).toBe('stop2');
  });

  it('Today: one ACTIVE goal unevaluated → no goal rule at all (it could be the one that comes first); the journey rules still shown', () => {
    const goals = [goal('a', { description: null }), goal('b')];
    const evals = new Map([['a', ev(null)], ['b', UNEV]]);
    expect(todayFriction(goals, J([]), NOW, evals)).toBeNull();
    expect(todayFriction(goals, J([stuckStep]), NOW, evals)?.method).toBe('not_yet_3_in_a_row');
    // An unevaluated goal that is not ACTIVE cannot hold a rule: it does not block the others.
    const done = [goal('a', { description: null }), goal('b', { status: 'DONE' })];
    expect(todayFriction(done, J([]), NOW, evals)?.method).toBe('no_steps');
  });
});

describe('§5 — the two reads in step (approval condition: duplicates in BOTH raw lists)', () => {
  const two = [goal('a'), goal('b')];
  const allUnevaluated = (m: Map<string, GoalEval>) => [...m.values()].every((e) => !e.evaluated);

  it('in step → each goal evaluated with its own last_step_at', () => {
    const m = evaluateGoals(two, rows({ a: at(ago(20)), b: null }));
    expect(m.get('a')).toEqual(ev(at(ago(20))));
    expect(m.get('b')).toEqual(ev(null));
  });

  it('a duplicate id in GET /goals → every goal unevaluated (a Set would have hidden it)', () => {
    const m = evaluateGoals([goal('a'), goal('a'), goal('b')], rows({ a: null, b: null }));
    expect(allUnevaluated(m)).toBe(true);
    expect(m.size).toBe(2);
  });

  it('a duplicate id in last-progress → every goal unevaluated, even when both rows agree', () => {
    const dup = { goals: [{ goal_id: 'a', last_step_at: null }, { goal_id: 'a', last_step_at: null }, { goal_id: 'b', last_step_at: null }] };
    expect(allUnevaluated(evaluateGoals(two, dup))).toBe(true);
  });

  // The cases ONLY the duplicate count catches: the lists have the same length, and every id of /goals is in
  // last-progress — a check by Set or by length alone calls them «in step» and hides goal b.
  it('a duplicate in GET /goals hiding a goal: goals [a, a] vs rows [a, b], same length → every goal unevaluated', () => {
    const m = evaluateGoals([goal('a'), goal('a')], rows({ a: null, b: null }));
    expect(allUnevaluated(m)).toBe(true);
  });

  it('the same duplicate in BOTH lists: goals [a, a] vs rows [a, a] → every goal unevaluated', () => {
    const dup = { goals: [{ goal_id: 'a', last_step_at: null }, { goal_id: 'a', last_step_at: at(ago(30)) }] };
    expect(allUnevaluated(evaluateGoals([goal('a'), goal('a')], dup))).toBe(true);
  });

  it('an empty, blank or missing id in either list → every goal unevaluated', () => {
    expect(allUnevaluated(evaluateGoals(two, { goals: [...rows({ a: null, b: null }).goals, { goal_id: '', last_step_at: null }] }))).toBe(true);
    expect(allUnevaluated(evaluateGoals(two, { goals: [{ goal_id: 'a', last_step_at: null }, { goal_id: '  ', last_step_at: null }] }))).toBe(true);
    expect(allUnevaluated(evaluateGoals(two, { goals: [{ goal_id: 'a', last_step_at: null }, { last_step_at: null }] }))).toBe(true);
    const m = evaluateGoals([goal('a'), goal('')], rows({ a: null, '': null }));
    expect(allUnevaluated(m)).toBe(true);
  });

  it('a goal created between the reads (only in GET /goals) → every goal unevaluated', () => {
    expect(allUnevaluated(evaluateGoals(two, rows({ a: at(ago(20)) })))).toBe(true);
  });

  it('a goal deleted between the reads (only in last-progress) → every goal unevaluated', () => {
    expect(allUnevaluated(evaluateGoals(two, rows({ a: null, b: null, gone: null })))).toBe(true);
  });

  it('a failed read (null), or the wrong shape → every goal unevaluated', () => {
    for (const bad of [null, undefined, {}, { goals: null }, { goals: 'x' }, [], 'goals', 7]) {
      expect(allUnevaluated(evaluateGoals(two, bad))).toBe(true);
    }
  });

  it('no goals, an empty list → nothing to evaluate, and that is in step', () => {
    expect(evaluateGoals([], { goals: [] }).size).toBe(0);
  });
});

describe('§5 — each goal on its own', () => {
  it('an unreadable last_step_at → that goal alone unevaluated; the other keeps its state', () => {
    for (const bad of ['yesterday', 12345, {}, '', undefined]) {
      const m = evaluateGoals([goal('a'), goal('b', { description: null })], { goals: [{ goal_id: 'a', last_step_at: bad }, { goal_id: 'b', last_step_at: null }] });
      expect(m.get('a')).toEqual(UNEV);
      expect(m.get('b')).toEqual(ev(null));
    }
  });

  it('the π contract: null is the ONLY «no target»; 0, −5, NaN, Infinity, "100", missing → unevaluated', () => {
    const ok = (o: Partial<FrictionGoal>) => evaluateGoals([goal('a', o)], rows({ a: null })).get('a')!.evaluated;
    expect(ok({ target_amount: null, progress: 0 })).toBe(true);
    expect(ok({ target_amount: 100, progress: 30 })).toBe(true);
    for (const t of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, '100', undefined]) {
      expect(ok({ target_amount: t, progress: 0 })).toBe(false);
    }
  });

  it('progress negative, not a finite number, or missing → unevaluated', () => {
    const ok = (p: unknown) => evaluateGoals([goal('a', { progress: p })], rows({ a: null })).get('a')!.evaluated;
    for (const p of [-1, Number.NaN, Number.POSITIVE_INFINITY, '5', undefined, null]) expect(ok(p)).toBe(false);
    expect(ok(0)).toBe(true);
  });

  it('the π condition is read from the goal, never from last-progress', () => {
    const reached = goal('a', { target_amount: 100, progress: 100 });
    // A last-progress row carrying its own (contradicting) π fields is ignored: only goal_id and last_step_at count.
    const row = { goals: [{ goal_id: 'a', last_step_at: at(ago(30)), target_amount: 1000, progress: 0 }] };
    const m = evaluateGoals([reached], row);
    expect(m.get('a')).toEqual(ev(at(ago(30))));
    expect(goalFriction(reached, NOW, m.get('a'))).toBeNull();
  });

  it('a correction after the last step does not reset the count: only last_step_at is read (the server excludes corrections)', () => {
    const g = goal('a', { updated_at: at(ago(1)) });              // corrected yesterday: the goal changed, no step logged
    expect(goalFriction(g, NOW, ev(at(ago(20))))?.value.daysWithout).toBe(20);
  });

  it('the one-day wait of steps_none_ticked does not delay progress_stopped (docs/C1_NEW_GOAL_GRACE.md §3)', () => {
    // Changed today, unticked steps, last logged step 20 days ago: the wait is steps_none_ticked's alone.
    const g = goal('a', { description: '- [ ] one\n- [ ] two', updated_at: at(TODAY) });
    const f = goalFriction(g, NOW, ev(at(ago(20))));
    expect(f?.method).toBe('progress_stopped');
    expect(f?.value.daysWithout).toBe(20);
  });
});

describe('the words, in 12 languages', () => {
  const LOCS = LOCALES.map((l) => l.code);
  const P = (loc: (typeof LOCS)[number]) => {
    const c = frictionCopy(loc);
    return { badge: c.badge.progress_stopped, state: c.state.progress_stopped, hint: c.hint.progress_stopped, method: c.method.progress_stopped, review: c.review.progress_stopped, lastStep: c.src.lastStep };
  };

  it('every language of the app has its own words — none falls back to English', () => {
    expect([...PROGRESS_COPY_LOCALES].sort()).toEqual([...LOCS].sort());
    expect(LOCS).toHaveLength(12);
    const en = P('en');
    for (const loc of LOCS.filter((l) => l !== 'en')) {
      const p = P(loc);
      for (const key of Object.keys(en) as (keyof typeof en)[]) expect(p[key], `${loc}.${key}`).not.toBe(en[key]);
    }
  });

  it('each string carries exactly the placeholders its screen fills', () => {
    for (const loc of LOCS) {
      const p = P(loc);
      expect(p.badge, loc).toContain('{d}');
      expect(p.state, loc).toContain('{d}'); expect(p.state, loc).toContain('{n}');
      expect(p.method, loc).toContain('{n}');
      expect(p.lastStep, loc).toContain('{d}');
      for (const s of [p.hint, p.review]) expect(s, loc).not.toMatch(/\{\w\}/);
    }
  });

  it('the review line claims no number of days, in any language (it is recomputed on every visit)', () => {
    for (const loc of LOCS) {
      expect(P(loc).review, loc).not.toMatch(/[0-9٠-٩۰-۹]/);
    }
  });

  it('it describes; it never judges (English), and leaves the person free to leave it', () => {
    const all = JSON.stringify(P('en')).toLowerCase();
    for (const w of ['should', 'must', 'fail', 'lazy', 'abandon', 'gave up', 'behind', 'not now']) expect(all).not.toContain(w);
    expect(P('en').hint).toMatch(/or leave it/);
    expect(P('ar').hint).toMatch(/أو تركه/);
  });
});
