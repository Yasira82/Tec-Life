/**
 * C1 — Life Friction, the rules (plan §4 C1 acceptance): the four rules the data supports, each exact at its
 * edges; fixed precedence; one point at most; no data → no point; JOURNEY off → no journey rule; every point
 * a C0 Observation; the words describe, never judge.
 */
import { describe, it, expect } from 'vitest';
import { goalFriction, stepFriction, measureFriction, todayFriction, FRICTION_PRECEDENCE, type FrictionGoal, type GoalEval } from '@/lib/life/friction';
import { canShow } from '@/lib/life/observation';
import { frictionCopy } from '@/lib/life/friction-copy';
import type { Journey, JourneyEntry, JourneyOutcome } from '@/lib-client/life/journey';
import { localDayKey, shiftDay } from '@/lib/life/step-week';
import { LOCALES } from '@/lib/i18n/locales';
const LOCS = LOCALES.map((l) => l.code);

const NOW = new Date('2026-11-29T15:00:00');
const TODAY = localDayKey(NOW);
const ago = (n: number) => shiftDay(TODAY, -n);
const iso = (day: string) => new Date(`${day}T10:00:00`).toISOString();
const goal = (id: string, description: string | null, o: Partial<FrictionGoal> = {}): FrictionGoal =>
  ({ id, title: `Goal ${id}`, description, status: 'ACTIVE', created_at: iso(ago(30)), updated_at: iso(ago(2)), ...o });
const stepEntry = (answers: [number, JourneyOutcome][], o: Partial<JourneyEntry> = {}): JourneyEntry => ({
  id: 's1', problem: 'p', understanding: 'u', step: 'Walk ten minutes', step_outcome: null, created_at: iso(ago(10)),
  days: answers.map(([n, a]) => ({ day: ago(n), answer: a })), ...o,
});
const J = (entries: JourneyEntry[], keeping = true): Journey => ({ keeping, entries });
// C1-advanced: the four original rules read a goal that is EVALUATED with no logged step — exactly their old input.
const EV: GoalEval = { evaluated: true, lastStepAt: null };
const all = (goals: FrictionGoal[]) => new Map(goals.map((g) => [g.id, EV]));

describe('the goal rules', () => {
  it('no step lines → no_steps; step lines none ticked → steps_none_ticked with the count; one ticked → nothing', () => {
    expect(goalFriction(goal('a', 'Just a note'), NOW, EV)?.method).toBe('no_steps');
    expect(goalFriction(goal('a', null), NOW, EV)?.method).toBe('no_steps');
    const f = goalFriction(goal('b', 'Intro\n- [ ] one\n- [ ] two'), NOW, EV)!;
    expect(f.method).toBe('steps_none_ticked');
    expect(f.value.stepCount).toBe(2);
    expect(goalFriction(goal('c', '- [x] one\n- [ ] two'), NOW, EV)).toBeNull();
  });

  it('only ACTIVE goals; a goal whose date cannot be read has no state (never a guess)', () => {
    expect(goalFriction(goal('d', null, { status: 'DONE' }), NOW, EV)).toBeNull();
    expect(goalFriction(goal('e', null, { status: 'ARCHIVED' }), NOW, EV)).toBeNull();
    expect(goalFriction(goal('f', null, { updated_at: 'nope' }), NOW, EV)).toBeNull();
  });

  it('a C0 Observation: kind friction, the goal as its record, with review_at 7 days after generation', () => {
    const f = goalFriction(goal('a', null), NOW, EV)!;
    expect(f.kind).toBe('friction');
    expect(f.source_records).toEqual([{ kind: 'goal', id: 'a', day: ago(2) }]);
    expect(f.review_at).toBe(new Date(NOW.getTime() + 7 * 86_400_000).toISOString());
  });
});

describe('steps_none_ticked waits a calendar day (docs/C1_NEW_GOAL_GRACE.md)', () => {
  const steps = '- [ ] First fast next Monday';
  it('a goal made today (last change today) has no state; the same goal changed yesterday does', () => {
    expect(goalFriction(goal('n', steps, { created_at: iso(TODAY), updated_at: iso(TODAY) }), NOW, EV)).toBeNull();
    expect(goalFriction(goal('n', steps, { created_at: iso(ago(1)), updated_at: iso(ago(1)) }), NOW, EV)?.method).toBe('steps_none_ticked');
  });
  it('an old goal whose steps were rewritten today waits too — the rule reads the last change', () => {
    expect(goalFriction(goal('o', steps, { created_at: iso(ago(30)), updated_at: iso(TODAY) }), NOW, EV)).toBeNull();
  });
  it('a change dated after today (clock skew) is not shown either', () => {
    expect(goalFriction(goal('s', steps, { updated_at: iso(shiftDay(TODAY, 1)) }), NOW, EV)).toBeNull();
  });
  it('the day boundary is the phone\'s calendar, not 24 hours: changed at 23:50 yesterday → shown at 00:10 today', () => {
    const now = new Date('2026-11-29T00:10:00');
    const g = goal('b', steps, { updated_at: new Date('2026-11-28T23:50:00').toISOString() });
    expect(goalFriction(g, now, EV)?.method).toBe('steps_none_ticked');
  });
  it('no_steps is unchanged: a goal made today with no step line still says so', () => {
    expect(goalFriction(goal('z', null, { created_at: iso(TODAY), updated_at: iso(TODAY) }), NOW, EV)?.method).toBe('no_steps');
  });
  it('one ticked step is still no state, whatever the day', () => {
    expect(goalFriction(goal('t', '- [x] one', { updated_at: iso(TODAY) }), NOW, EV)).toBeNull();
  });
  it('Today: a new goal does not take the point; an older goal with unticked steps still can', () => {
    const fresh = goal('f', steps, { created_at: iso(TODAY), updated_at: iso(TODAY) });
    const old = goal('o', steps, { created_at: iso(ago(40)), updated_at: iso(ago(3)) });
    expect(todayFriction([fresh], J([]), NOW, all([fresh]))).toBeNull();
    expect(todayFriction([fresh, old], J([]), NOW, all([fresh, old]))?.value.goalId).toBe('o');
  });
});

describe('«not yet» three days in a row', () => {
  it('three consecutive «not yet», the latest today → a point with the three days as its records', () => {
    const f = stepFriction(J([stepEntry([[2, 'NOT_YET'], [1, 'NOT_YET'], [0, 'NOT_YET']])]), NOW)!;
    expect(f.method).toBe('not_yet_3_in_a_row');
    expect(f.value.subject).toBe('Walk ten minutes');
    expect(f.source_records.map((r) => r.day)).toEqual([ago(0), ago(1), ago(2)]);
    expect(f.period).toEqual({ from: ago(2), to: ago(0) });
  });

  it('the latest yesterday still counts; the day before yesterday does not (it is no longer current)', () => {
    expect(stepFriction(J([stepEntry([[3, 'NOT_YET'], [2, 'NOT_YET'], [1, 'NOT_YET']])]), NOW)).not.toBeNull();
    expect(stepFriction(J([stepEntry([[4, 'NOT_YET'], [3, 'NOT_YET'], [2, 'NOT_YET']])]), NOW)).toBeNull();
  });

  it.each([
    ['only two answers', [[1, 'NOT_YET'], [0, 'NOT_YET']]],
    ['a gap between the days', [[3, 'NOT_YET'], [1, 'NOT_YET'], [0, 'NOT_YET']]],
    ['«partly» among them', [[2, 'NOT_YET'], [1, 'PARTLY'], [0, 'NOT_YET']]],
    ['the latest answer is «done»', [[3, 'NOT_YET'], [2, 'NOT_YET'], [1, 'NOT_YET'], [0, 'DONE']]],
  ] as [string, [number, JourneyOutcome][]][])('%s → no point', (_n, answers) => {
    expect(stepFriction(J([stepEntry(answers)]), NOW)).toBeNull();
  });

  it('JOURNEY off → no point, whatever the answers', () => {
    expect(stepFriction(J([stepEntry([[2, 'NOT_YET'], [1, 'NOT_YET'], [0, 'NOT_YET']])], false), NOW)).toBeNull();
  });
});

describe('a «before» with no «after»', () => {
  const m = (id: string, day: string, o: Partial<JourneyEntry> = {}): JourneyEntry => ({
    id, problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: iso(day),
    measure_kind: 'NUMBER', measure_label: 'Cigarettes a day', baseline_value: 15, baseline_at: iso(day), followup_status: null, ...o,
  });

  it('the newest unanswered one, with its label as written', () => {
    const f = measureFriction(J([m('old', ago(9)), m('new', ago(3))]), NOW)!;
    expect(f.method).toBe('measure_without_followup');
    expect(f.source_records).toEqual([{ kind: 'measure', id: 'new', day: ago(3) }]);
    expect(f.value.measureLabel).toBe('Cigarettes a day');
  });

  it.each([
    ['an «after» recorded', { followup_status: 'MEASURED' as const, followup_value: 9 }],
    ['«after» answered as unknown', { followup_status: 'UNKNOWN' as const }],
    ['«after» answered as not measured', { followup_status: 'NOT_MEASURED' as const }],
    ['no «before» value', { baseline_value: null }],
    ['no readable date', { baseline_at: 'x' }],
    ['no label', { measure_label: '  ' }],
  ])('%s → no point', (_n, o) => {
    expect(measureFriction(J([m('a', ago(3), o)]), NOW)).toBeNull();
  });

  it('JOURNEY off → no point', () => {
    expect(measureFriction(J([m('a', ago(3))], false), NOW)).toBeNull();
  });
});

describe('Today: one point at most, by the fixed precedence', () => {
  const stuck = stepEntry([[2, 'NOT_YET'], [1, 'NOT_YET'], [0, 'NOT_YET']]);
  const measured: JourneyEntry = { ...stuck, id: 'm1', step: null, days: [], measure_kind: 'NUMBER', measure_label: 'x', baseline_value: 3, baseline_at: iso(ago(4)), followup_status: null };

  it('the order is fixed', () => {
    expect(FRICTION_PRECEDENCE).toEqual(['not_yet_3_in_a_row', 'measure_without_followup', 'progress_stopped', 'steps_none_ticked', 'no_steps']);
  });

  it('step → measure → steps none ticked → no steps', () => {
    const goals = [goal('nosteps', null), goal('unticked', '- [ ] a')];
    expect(todayFriction(goals, J([stuck, measured]), NOW, all(goals))?.method).toBe('not_yet_3_in_a_row');
    expect(todayFriction(goals, J([measured]), NOW, all(goals))?.method).toBe('measure_without_followup');
    expect(todayFriction(goals, J([]), NOW, all(goals))?.method).toBe('steps_none_ticked');
    expect(todayFriction([goal('nosteps', null)], J([]), NOW, all([goal('nosteps', null)]))?.method).toBe('no_steps');
  });

  it('between goals, the oldest first', () => {
    const gs = [goal('young', null, { created_at: iso(ago(1)) }), goal('old', null, { created_at: iso(ago(50)) })];
    const f = todayFriction(gs, null, NOW, all(gs))!;
    expect(f.value.goalId).toBe('old');
  });

  it('no data → no point; JOURNEY off still allows the goal rules (they read goals only)', () => {
    expect(todayFriction([], null, NOW, all([]))).toBeNull();
    expect(todayFriction([goal('a', '- [x] done')], J([stuck], false), NOW, all([goal('a', '- [x] done')]))).toBeNull();
    expect(todayFriction([goal('a', null)], J([stuck], false), NOW, all([goal('a', null)]))?.method).toBe('no_steps');
  });
});

describe('the record itself, for «How do we know this?» (owner review of #144)', () => {
  it('a goal rule carries the step lines as written; its day is the goal’s last change (updated_at)', () => {
    const f = goalFriction(goal('b', 'Intro\n- [ ] Call the bank\n- [ ] Open  a note'), NOW, EV)!;
    expect(f.value.stepLines).toEqual(['Call the bank', 'Open  a note']);
    expect(f.source_records[0]!.day).toBe(ago(2));
    expect(goalFriction(goal('a', 'just words'), NOW, EV)!.value.stepLines).toEqual([]);
  });

  it('the step rule carries its three answers; the measure rule its value before the step', () => {
    const s3 = stepFriction(J([stepEntry([[2, 'NOT_YET'], [1, 'NOT_YET'], [0, 'NOT_YET']])]), NOW)!;
    expect(s3.value.answers).toEqual([{ day: ago(0), answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(2), answer: 'NOT_YET' }]);
    const m = measureFriction(J([{ id: 'm', problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: iso(ago(3)),
      measure_kind: 'NUMBER', measure_label: 'Cups', baseline_value: 7, baseline_at: iso(ago(3)), followup_status: null }]), NOW)!;
    expect(m.value.measureBefore).toBe(7);
  });

  it('every point returned passes C0’s canShow', () => {
    for (const f of [goalFriction(goal('a', null), NOW, EV), stepFriction(J([stepEntry([[2, 'NOT_YET'], [1, 'NOT_YET'], [0, 'NOT_YET']])]), NOW), todayFriction([goal('a', null)], null, NOW, all([goal('a', null)]))]) {
      expect(f).not.toBeNull();
      expect(canShow(f!, NOW)).toBe(true);
    }
  });
});

describe('review_at: per computation, the recomputation is the review (owner decision, 29 Nov 2026)', () => {
  const later = new Date(NOW.getTime() + 3 * 86_400_000);
  it('a recomputation is a new observation: its own generated_at, and review_at = generated_at + 7 days', () => {
    const g = goal('a', null);
    const first = goalFriction(g, NOW, EV)!;
    const again = goalFriction(g, later, EV)!;
    expect(first.generated_at).toBe(NOW.toISOString());
    expect(again.generated_at).toBe(later.toISOString());
    expect(Date.parse(again.review_at!) - Date.parse(again.generated_at)).toBe(7 * 86_400_000);
  });

  it('it reads the current records: a change removes the point at once, with no wait for review_at', () => {
    expect(goalFriction(goal('a', null), NOW, EV)).not.toBeNull();
    expect(goalFriction(goal('a', '- [ ] one\n- [x] two'), NOW, EV)).toBeNull();
    expect(stepFriction(J([stepEntry([[2, 'NOT_YET'], [1, 'NOT_YET'], [0, 'DONE']])]), NOW)).toBeNull();
  });

  it('a point HELD past its own review_at is not shown (canShow)', () => {
    const held = goalFriction(goal('a', null), NOW, EV)!;
    expect(canShow(held, new Date(NOW.getTime() + 7 * 86_400_000))).toBe(false);
    expect(canShow(held, new Date(NOW.getTime() + 6 * 86_400_000))).toBe(true);
  });

  it('no screen text claims a number of days for the review, in any language', () => {
    for (const loc of LOCS) {
      for (const t of Object.values(frictionCopy(loc).review)) expect(t).not.toMatch(/[0-9٠-٩۰-۹]/);
    }
  });
});

describe('data that cannot be read never throws (owner review of #144)', () => {
  const withDays = (days: unknown) => J([{ ...stepEntry([]), days: days as JourneyEntry['days'] }]);
  it.each([
    ['a day that is not a date', [{ day: 'yesterday', answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['an impossible date', [{ day: '2026-02-30', answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['a month out of range (an Invalid Date — toISOString would throw)', [{ day: '2026-13-40', answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['month 00', [{ day: '2026-00-10', answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['day 00', [{ day: '2026-12-00', answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['all nines', [{ day: '9999-99-99', answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['an unknown answer', [{ day: ago(2), answer: 'MAYBE' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['a null answer row', [null, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]],
    ['days not a list', 'nope'],
  ])('%s → no throw, and no point from the unreadable row', (_n, days) => {
    expect(() => stepFriction(withDays(days), NOW)).not.toThrow();
    expect(stepFriction(withDays(days), NOW)).toBeNull();
    expect(() => todayFriction([], withDays(days), NOW, all([]))).not.toThrow();
  });

  it('an unreadable row among readable ones is skipped: three valid consecutive «not yet» still count', () => {
    const f = stepFriction(withDays([{ day: 'x', answer: 'NOT_YET' }, { day: ago(2), answer: 'NOT_YET' }, { day: ago(1), answer: 'NOT_YET' }, { day: ago(0), answer: 'NOT_YET' }]), NOW);
    expect(f?.source_records.map((r) => r.day)).toEqual([ago(0), ago(1), ago(2)]);
  });
});

describe('the words describe the state; they never judge the person', () => {
  it('no «should», «must», «fail», «lazy», «only», «why didn’t you» in English', () => {
    const all = JSON.stringify(frictionCopy('en')).toLowerCase();
    for (const w of ['should', 'must', 'fail', 'lazy', ' only ', 'why didn', 'not now']) expect(all).not.toContain(w);
  });

  it('every suggestion leaves the person free to leave it', () => {
    for (const loc of ['en', 'ar'] as const) {
      const h = frictionCopy(loc).hint;
      expect(h.not_yet_3_in_a_row).toMatch(loc === 'en' ? /or leave it/ : /أو تركها/);
      expect(h.measure_without_followup).toMatch(loc === 'en' ? /or leave it/ : /أو تركه/);
    }
  });
});
