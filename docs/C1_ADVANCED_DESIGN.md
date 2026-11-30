# C1-advanced · «Progress stopped since…» — design (rev. 1, 30 Nov 2026)

**Status:** design only, for the owner's review. No code is written until it is approved.
**This file is the one reference for C1-advanced.** Later revisions edit this file; there is no second design document.

Plan: `tec-knowledge-base/audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md` §4 (C1, «needs BE (no MIG):
"progress stopped since…"») and §5 step 3 («B2 · C1 (stopped progress) · C2»). It adds **one** rule to C1's Life
Friction (Tec-Life #144, `src/lib/life/friction.ts`), using the read backend batch 1 already deployed:
`GET /goals/last-progress` (tec-core-backend #551).

## 1. What it is

A fifth friction rule: an **active goal on which the person had logged progress, and has logged none for N days**.
It describes the state of the record, never the person: the screen says when the last progress was logged, not
that they «stopped» or «failed».

## 2. Facts from the code

| Fact | Where |
|---|---|
| A progress move is logged in `life_goal_progress` as `kind: 'step'` (it moved the total up) or `'correction'` (down). A correction is never counted as effort | tec-life-service `moveProgress` |
| `GET /goals/last-progress` → `{ goals: [{ goal_id, last_step_at }] }`: for each of the person's goals, the instant of the **last `step`** (corrections excluded), or `null` if there was none. Ties broken by id | `lastProgress` (batch 1, item 5) |
| `last_step_at` is the instant the step was **logged** (server time, UTC), not a day the person chose. There is no `local_day` on progress | schema |
| Progress can be logged on any goal, with or without a π target | `addProgress` |
| The four C1 rules today: `not_yet_3_in_a_row` → `measure_without_followup` → `steps_none_ticked` → `no_steps`; at most one point on Today; one state per goal in My goals; every point goes through C0's `makeObservation` + `canShow` | `friction.ts` |
| Tec-Life has no BFF route for it yet | `src/app/api/bff/life/goals/` |

No backend change and no migration are needed. The frontend adds one BFF route, one rule, its copy and tests.

## 3. The rule

`progress_stopped` holds for a goal when **all** of these are true:
1. the goal is `ACTIVE`;
2. it has a logged step: `last_step_at` is not null (a goal never progressed is not «stopped»; D1);
3. if it has a π target, it is not reached (`progress < target_amount`);
4. the last step's day is **N or more days before today** (D2), both days on the phone's calendar (D4).

The record shown under «How do we know this?»:
- the date of the last logged step;
- the rule: «no step logged since then»;
- that a correction (a lowering) is not counted as a step.

## 4. Where it goes

- **My goals:** it is that goal's one state. A goal has at most one state, so for the same goal `progress_stopped`
  comes **before** `steps_none_ticked` and `no_steps` (D3).
- **Today:** the one point, by the precedence (D3):
  `not_yet_3_in_a_row` → `measure_without_followup` → **`progress_stopped`** → `steps_none_ticked` → `no_steps`.
  Between goals with the same rule, the oldest goal first (as today).
- **The action:** «Open the goal» (My goals), where progress is logged. No coach action, no «not now» (removed from
  C1's first version by the owner).
- **Review:** recomputed on every load and after any progress logged. That recomputation is the review, as in C0's
  decision of 29 Nov. `review_at` is generated_at + 7 days for that computation only.

## 5. A read that fails (D5)

The rule needs `last-progress`. If that read fails or is malformed, `progress_stopped` cannot be evaluated. Showing a
lower goal rule instead could show the wrong point (one the precedence puts below a stop the screen could not see).

**Recommendation:** while `last-progress` is unread, **no goal rule is shown on Today** (the journey rules still are),
and My goals shows **no state** for goals with logged progress. Unknown is no.

## 6. Decisions for the owner

| # | Question | Recommendation | Why |
|---|---|---|---|
| **D1** | Which goals | **Only goals with at least one logged step** | «Stopped» needs a start. A goal never progressed is covered by the step-line rules |
| **D2** | N: how many days without a logged step | **14 days** | Long enough not to flag an ordinary week; the same as the step window's default. Alternatives: 7 (C0's review cadence) or 30 |
| **D3** | Its place in the precedence | **After the two journey rules, before the two goal step-line rules** — on Today and within one goal | It rests on logged activity, which is more specific than the shape of the step lines |
| **D4** | The day of the last step | **The phone's current calendar day of `last_step_at`**, as C1 already does for `updated_at` | No `local_day` is stored for progress. A change of time zone can move it by one day, and only near the N-day boundary. Storing a day would need a migration; not proposed |
| **D5** | `last-progress` unread | **No goal rule on Today, no state for those goals in My goals** | Never a lower point in place of one the screen could not see |
| **D6** | Wording | Describe the record: «Last progress logged on this goal: {date}. None since.» Never «you stopped» | C1's tone rule; checked in all 12 languages |

## 7. Tests and acceptance

**Unit** (pure `friction.ts`, the clock and the day converter as inputs):
- the four conditions, each one alone failing it;
- N−1 days → no; N days → yes;
- a correction after the last step does not reset the count (the read already excludes corrections);
- a reached π goal, a done goal and a goal never progressed → no;
- one state per goal (beats `steps_none_ticked` / `no_steps` for the same goal);
- Today's precedence across all five rules;
- `last-progress` unread or malformed → no goal rule on Today, no state for those goals;
- the local day at midnight in a non-UTC zone (the converter is the phone's).

**BFF:** forwards `GET` only, the owner from the session; 401 without one.

**Components:**
- Today: the card, the date, «how do we know», «Open the goal».
- My goals: the goal's state.

**E2E** (redesign suite, variables in both processes): Arabic, Pi Browser width, 44×44, nothing scrolls sideways.

**Copy:** 12 languages.

**After deploy:** checked on the owner's phone.

## 8. Order, approvals, rollback

1. This design → the owner's review → approval.
2. Frontend PR → the owner's merge → Vercel → checked on the phone. No backend PR.

**Rollback:** revert the frontend PR. Nothing is stored; the backend read stays as it is.
