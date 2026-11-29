/**
 * C1 — Life Friction, the rules (plan §4 C1 acceptance): the four rules the data supports, each exact at its
 * edges; fixed precedence; one point at most; no data → no point; JOURNEY off → no journey rule; every point
 * a C0 Observation; the words describe, never judge.
 */
import { describe, it, expect } from 'vitest';
import { goalFriction, stepFriction, measureFriction, todayFriction, FRICTION_PRECEDENCE, type FrictionGoal } from '@/lib/life/friction';
import { frictionCopy } from '@/lib/life/friction-copy';
import type { Journey, JourneyEntry, JourneyOutcome } from '@/lib-client/life/journey';
import { localDayKey, shiftDay } from '@/lib/life/step-week';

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

describe('the goal rules', () => {
  it('no step lines → no_steps; step lines none ticked → steps_none_ticked with the count; one ticked → nothing', () => {
    expect(goalFriction(goal('a', 'Just a note'), NOW)?.method).toBe('no_steps');
    expect(goalFriction(goal('a', null), NOW)?.method).toBe('no_steps');
    const f = goalFriction(goal('b', 'Intro\n- [ ] one\n- [ ] two'), NOW)!;
    expect(f.method).toBe('steps_none_ticked');
    expect(f.value.stepCount).toBe(2);
    expect(goalFriction(goal('c', '- [x] one\n- [ ] two'), NOW)).toBeNull();
  });

  it('only ACTIVE goals; a goal whose date cannot be read has no state (never a guess)', () => {
    expect(goalFriction(goal('d', null, { status: 'DONE' }), NOW)).toBeNull();
    expect(goalFriction(goal('e', null, { status: 'ARCHIVED' }), NOW)).toBeNull();
    expect(goalFriction(goal('f', null, { updated_at: 'nope' }), NOW)).toBeNull();
  });

  it('a C0 Observation: kind friction, the goal as its record, reviewed after 7 days at most', () => {
    const f = goalFriction(goal('a', null), NOW)!;
    expect(f.kind).toBe('friction');
    expect(f.source_records).toEqual([{ kind: 'goal', id: 'a', day: ago(2) }]);
    expect(f.review_at).toBe(new Date(NOW.getTime() + 7 * 86_400_000).toISOString());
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
    expect(FRICTION_PRECEDENCE).toEqual(['not_yet_3_in_a_row', 'measure_without_followup', 'steps_none_ticked', 'no_steps']);
  });

  it('step → measure → steps none ticked → no steps', () => {
    const goals = [goal('nosteps', null), goal('unticked', '- [ ] a')];
    expect(todayFriction(goals, J([stuck, measured]), NOW)?.method).toBe('not_yet_3_in_a_row');
    expect(todayFriction(goals, J([measured]), NOW)?.method).toBe('measure_without_followup');
    expect(todayFriction(goals, J([]), NOW)?.method).toBe('steps_none_ticked');
    expect(todayFriction([goal('nosteps', null)], J([]), NOW)?.method).toBe('no_steps');
  });

  it('between goals, the oldest first', () => {
    const f = todayFriction([goal('young', null, { created_at: iso(ago(1)) }), goal('old', null, { created_at: iso(ago(50)) })], null, NOW)!;
    expect(f.value.goalId).toBe('old');
  });

  it('no data → no point; JOURNEY off still allows the goal rules (they read goals only)', () => {
    expect(todayFriction([], null, NOW)).toBeNull();
    expect(todayFriction([goal('a', '- [x] done')], J([stuck], false), NOW)).toBeNull();
    expect(todayFriction([goal('a', null)], J([stuck], false), NOW)?.method).toBe('no_steps');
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
