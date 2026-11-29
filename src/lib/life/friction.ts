// C1 — Life Friction (owner, 2026-11-28; KB audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md §4 C1 and
// the approved Mockup 2: «اليوم — نقطة تعطيل واحدة», «أهدافي — حالة كل هدف»): where the person's own records
// show a goal or a step has stalled — said as a state, never as a judgement of the person.
//
// The four rules the current data supports (C0's methods), and nothing else:
//   no_steps                  an ACTIVE goal whose description has no step lines;
//   steps_none_ticked         an ACTIVE goal with step lines, none of them ticked;
//   not_yet_3_in_a_row        the step being followed answered «not yet» on three consecutive days, the latest
//                             of them today or yesterday (step answers exist for the last 14 days only);
//   measure_without_followup  a «before» value recorded on a summary, and the «after» question never answered
//                             (an «after» marked unknown / not measured was answered — it is not a friction).
// Not here: «progress stopped since…» (needs a backend read — the last progress date per goal is not returned);
// «no follow-up for N days» (tick dates are not stored). No «not now» (owner: removed from the first version).
//
// Fixed precedence for Today's ONE point (owner: at most one): not_yet_3_in_a_row → measure_without_followup →
// steps_none_ticked → no_steps; between goals, the oldest active goal first (it has waited longest).
// A goal has at most one state; its two rules cannot both hold.
//
// Privacy: the two journey rules read the journey only while «keep my journey summaries» is on. The goal
// rules read the goals only. No data → no point. Recomputed from the records just read on every load
// and on every new step answer: that recomputation is the review (C0, owner decision 29 Nov 2026) — a change
// to the records changes or removes the point at once. Each point's review_at is generated_at + 7 days for
// that computation only; it is NOT a deadline across visits, and nothing here claims the point stops after
// 7 days (no first-seen date is kept — a separate decision). Every point passes C0's canShow before it is
// returned (make), so a point held past its review_at is never shown. Pure: no fetch, no storage.
//
// The day on a goal rule's record is the goal's LAST CHANGE (updated_at) — the only date the goal carries
// that a change of its steps moves. It is NOT when the friction began: a title edit moves it too, and the
// screen labels it «last change to the goal», never as the friction's date (owner review of #144).
//
// Data that cannot be read never breaks a screen: an answer with no real day or an unknown value is left
// out before anything is counted, so makeObservation never sees it (owner review of #144).
import type { Journey } from '@/lib-client/life/journey';
import { canShow, isDayKey, makeObservation, type Observation, type SourceRecord } from './observation';
import { followedStep, localDayKey, shiftDay } from './step-week';
import { parseSteps } from './steps';

export type FrictionMethod = 'no_steps' | 'steps_none_ticked' | 'not_yet_3_in_a_row' | 'measure_without_followup';
export const FRICTION_PRECEDENCE: readonly FrictionMethod[] = ['not_yet_3_in_a_row', 'measure_without_followup', 'steps_none_ticked', 'no_steps'];

export interface FrictionValue {
  goalId: string | null;
  /** The goal's title, or the step's text — the person's own words. */
  subject: string | null;
  /** steps_none_ticked: how many step lines the goal has. */
  stepCount: number | null;
  /** measure_without_followup: the measure's label, as the person wrote it. */
  measureLabel: string | null;
  // What «How do we know this?» shows of the record itself (owner review of #144) — read from data already held:
  /** Goal rules: the step lines as written (empty for no_steps). */
  stepLines: string[] | null;
  /** not_yet_3_in_a_row: the three answers, newest first. */
  answers: { day: string; answer: 'NOT_YET' }[] | null;
  /** measure_without_followup: the value recorded before the step. */
  measureBefore: number | null;
}

export type Friction = Observation<FrictionValue> & { method: FrictionMethod };

export interface FrictionGoal { id: string; title: string; description: string | null; status: string; created_at: string; updated_at: string }

const ANSWERS = new Set(['DONE', 'PARTLY', 'NOT_YET']);
const EMPTY = { stepLines: null, answers: null, measureBefore: null } as const;

const dayOf = (iso: unknown): string | null => {
  if (typeof iso !== 'string') return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? localDayKey(new Date(t)) : null;
};

/** Built through C0, and only returned when C0's canShow allows it — every rule, every screen. */
function make(method: FrictionMethod, records: SourceRecord[], value: FrictionValue, now: Date): Friction | null {
  const days = records.map((r) => r.day).sort();
  const f = makeObservation<FrictionValue>({
    kind: 'friction', method, value, now, source_records: records,
    period: { from: days[0]!, to: days[days.length - 1]! },
  }) as Friction;
  return canShow(f, now) ? f : null;
}

/** A goal's one state, or null when none of the goal rules holds (which is NOT a claim that all is well). */
export function goalFriction(goal: FrictionGoal, now: Date): Friction | null {
  if (goal.status !== 'ACTIVE') return null;
  const day = dayOf(goal.updated_at);
  if (day === null) return null;                        // no readable date → no observation (never a guess)
  const steps = parseSteps(goal.description);
  const record: SourceRecord = { kind: 'goal', id: goal.id, day };
  const base = { ...EMPTY, goalId: goal.id, subject: goal.title, stepCount: null, measureLabel: null, stepLines: steps.map((x) => x.text) };
  if (steps.length === 0) return make('no_steps', [record], base, now);
  if (steps.every((s) => !s.done)) return make('steps_none_ticked', [record], { ...base, stepCount: steps.length }, now);
  return null;
}

/** The step being followed, answered «not yet» on 3 consecutive days ending today or yesterday. */
export function stepFriction(journey: Journey | null, now: Date): Friction | null {
  if (!journey?.keeping) return null;
  const entry = followedStep(journey.entries, now);
  if (!entry?.step) return null;
  // Only answers with a real day and a known value are counted (an unreadable one never throws).
  const answered = (Array.isArray(entry.days) ? entry.days : [])
    .filter((d) => d && isDayKey(d.day) && ANSWERS.has(d.answer as string))
    .sort((a, b) => (a.day < b.day ? 1 : -1));
  const last3 = answered.slice(0, 3);
  if (last3.length < 3 || last3.some((d) => d.answer !== 'NOT_YET')) return null;
  const [a, b, c] = last3.map((d) => d.day);
  if (b !== shiftDay(a!, -1) || c !== shiftDay(a!, -2)) return null;
  const today = localDayKey(now);
  if (a! < shiftDay(today, -1) || a! > today) return null;
  return make('not_yet_3_in_a_row', last3.map((d) => ({ kind: 'step_day', id: entry.id, day: d.day })),
    { ...EMPTY, goalId: null, subject: entry.step, stepCount: null, measureLabel: null, answers: last3.map((d) => ({ day: d.day, answer: 'NOT_YET' as const })) }, now);
}

/** The newest «before» value whose «after» question was never answered. */
export function measureFriction(journey: Journey | null, now: Date): Friction | null {
  if (!journey?.keeping) return null;
  let best: { id: string; day: string; label: string; before: number } | null = null;
  for (const e of journey.entries) {
    if (typeof e.baseline_value !== 'number' || !Number.isFinite(e.baseline_value)) continue;
    if (e.followup_status != null || e.followup_value != null) continue;   // answered, one way or another
    const label = typeof e.measure_label === 'string' && e.measure_label.trim() !== '' ? e.measure_label : null;
    const day = dayOf(e.baseline_at);
    if (label === null || day === null) continue;
    if (!best || day > best.day) best = { id: e.id, day, label, before: e.baseline_value };
  }
  if (!best) return null;
  return make('measure_without_followup', [{ kind: 'measure', id: best.id, day: best.day }],
    { ...EMPTY, goalId: null, subject: null, stepCount: null, measureLabel: best.label, measureBefore: best.before }, now);
}

/** Today's one point, by the fixed precedence — or null. Every candidate has passed C0's canShow (make). */
export function todayFriction(goals: readonly FrictionGoal[], journey: Journey | null, now: Date): Friction | null {
  const step = stepFriction(journey, now);
  if (step) return step;
  const measure = measureFriction(journey, now);
  if (measure) return measure;
  const byAge = [...goals].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));
  for (const method of ['steps_none_ticked', 'no_steps'] as const) {
    for (const g of byAge) {
      const f = goalFriction(g, now);
      if (f?.method === method) return f;
    }
  }
  return null;
}
