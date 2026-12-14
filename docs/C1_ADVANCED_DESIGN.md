# C1-advanced · «Progress stopped since…» — design (rev. 3, 30 Nov 2026) — **Design Approved** (owner, 30 Nov)

**Status: Design Approved (owner, 30 Nov 2026), on rev. 3.** The approval covers the design only: it allows the
frontend PR. Merging and deploying each need their own review.

**Implementation condition set with the approval:** the in-step check (§5) rejects an empty or **duplicated**
`goal_id` in **both** lists — `GET /goals` as well as `last-progress`. A duplicate in `GET /goals` would vanish if
the list were turned into a set before it is checked, so duplicates are counted on the raw lists. A test for it is
part of D5's tests.
**This file is the one reference for C1-advanced.** Later revisions edit this file; there is no second design document.

Plan: `tec-knowledge-base/audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md` §4 (C1, «needs BE (no MIG):
"progress stopped since…"») and §5 step 3 («B2 · C1 (stopped progress) · C2»). It adds **one** rule to C1's Life
Friction (Tec-Life #144, `src/lib/life/friction.ts`), using the read backend batch 1 already deployed:
`GET /goals/last-progress` (tec-core-backend #551).

**Revision 2** follows the owner's review of rev. 1:
- D1–D4 and D6 are approved in principle.
- **D5** is made strict, and partial reads are defined: §5.
- **The π-target check** says where its data comes from: §3, condition 3.
- **The day count** is defined in calendar days: §3, condition 4.

**Revision 3** follows the owner's review of rev. 2, which approved the approach and asked for two clarifications:
- **The two lists must match:** §5. The goal ids of `GET /goals` and of `last-progress` are compared, and a
  mismatch makes the two reads not in step.
- **The π-target contract:** §3, condition 3. `null` is the only «no target»; zero, a negative number or a
  non-number is invalid, not «no target».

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
| The goals the screens already read (`GET /goals`, `useGoals`) carry `status`, `target_amount` (number or null) and `progress` (number). **`last-progress` does not**: it carries only `goal_id` and `last_step_at` | `useLife.ts` `LifeGoal` · `lastProgress` |
| `last-progress` lists **every** goal of the person (one row each, `last_step_at` null when there was no step) | `lastProgress`: `findMany` over the person's goals |
| `GET /goals` also lists **every** goal of the person, whatever its status. So the two reads should carry exactly the same set of goal ids | `listGoals`: `findMany({ where: { user_id } })` |
| The API never stores a π target of zero or below: every write passes `cleanTarget`, which keeps a finite number > 0 and turns anything else into `null`. `progress` is clamped at 0 or above (`addProgress`) | `cleanTarget` · `addProgress` |

No backend change and no migration are needed. The frontend adds one BFF route, one rule, its copy and tests.

## 3. The rule

`progress_stopped` holds for a goal when **all** of these are true:
1. the goal is `ACTIVE`;
2. it has a logged step: `last_step_at` is not null (a goal never progressed is not «stopped»; D1);
3. if it has a π target, it is not reached. **The data comes from the goal as `GET /goals` returns it**
   (`target_amount`, `progress`), never from `last-progress`, which carries neither:
   **the contract, exactly** (rev. 3), matching what the API stores:

   | `target_amount` | `progress` | Meaning |
   |---|---|---|
   | `null` | a finite number ≥ 0 | **no π target**: the condition holds |
   | a finite number > 0 | a finite number ≥ 0, < target | a target, **not reached**: the condition holds |
   | a finite number > 0 | a finite number ≥ target | **reached**: the rule does not hold |
   | `0`, a negative number, `NaN`, `Infinity`, a string, missing | — | **invalid**: the API never writes it, so its presence means the data is not what the contract says. The goal is **unevaluated** (§5), never «no target» |
   | — | negative, not a finite number, missing | **invalid**: the goal is **unevaluated** |

   `null` is the only value that means «no target». A zero is not read as «no target».
4. **calendar days, never hours** (D2, D4):
   - `last_step_local_day` = the phone's calendar day of `last_step_at` (`localDayKey(new Date(last_step_at))`),
     computed in the frontend, never on the server;
   - `today_local` = the phone's calendar day now;
   - `days_without_progress = today_local − last_step_local_day`, a difference of two calendar dates
     (`Date.UTC` of each `YYYY-MM-DD`, divided by 86 400 000), not of two instants;
   - the rule holds when `days_without_progress ≥ 14`. 13 → no; 14 → yes. A step logged at 23:59 and one logged at
     00:01 the next day are one calendar day apart, whatever the hours between them.

The record shown under «How do we know this?»:
- the date of the last logged step: its **local** calendar day, as above;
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

## 5. A read that fails, or is incomplete (D5, rev. 2)

The rule needs `last-progress`. A read that fails is never evidence that there was no progress. Showing a lower goal
rule in its place could show the wrong point: one the precedence puts below a stop the screen could not see. And
when the read fails entirely, the screen does not even know **which** goals had progress.

**First, the two reads must be in step (rev. 3).** The set of goal ids in `GET /goals` and the set in `last-progress`
are compared before any goal is evaluated:
- every `goal_id` in `last-progress` appears **once** (a duplicate → not in step);
- the two sets are **equal**: no id only in one of them, whether a goal created or deleted between the two reads,
  or an extra row;
- every `goal_id` is a non-empty string.

If they are **not in step**, every goal is unevaluated for this computation, exactly as if `last-progress` had
failed. No goal rule is shown on Today, no state is shown in My goals, and the journey rules are unaffected. The
next load reads both again. The comparison is of ids only; nothing about a goal is taken from `last-progress` but
its `last_step_at`.

**Then each goal is either evaluated or unevaluated.** With the two reads in step, a goal is **evaluated** only when
all of these hold:
- the `last-progress` response has the expected shape (`goals` is a list);
- exactly one row for that `goal_id` is in it;
- the row's `last_step_at` is `null` or an instant `Date.parse` reads;
- its `target_amount` and `progress` follow the contract in §3, condition 3 (`target_amount` null or a finite
  number > 0; `progress` a finite number ≥ 0).

Anything else makes the goal **unevaluated**:
- a row whose `last_step_at` is neither `null` nor a readable instant;
- a `target_amount` or `progress` outside the contract;
- `last-progress` that failed, or came back in the wrong shape (then **every** goal is unevaluated).

**What the screens show:**

| Where | Rule |
|---|---|
| **Today** | A goal rule (`progress_stopped`, `steps_none_ticked`, `no_steps`) is shown **only when every active goal is evaluated**. If any active goal is unevaluated, **no goal rule is shown at all**: the precedence crosses goals (the oldest first), so a single unknown goal could be the one that should have come first. The two journey rules are unaffected |
| **My goals** | An **evaluated** goal shows its one state, as decided by the rules. An **unevaluated** goal shows **no state at all**, not even a lower one, because its `progress_stopped` was not ruled out |
| Both | A failed or incomplete read is never shown as «no progress», and never as «all fine». It is simply not shown, as any C1 point is when its record cannot be read |

## 6. Decisions for the owner

| # | Question | Recommendation | Why |
|---|---|---|---|
| **D1** | Which goals | **Only goals with at least one logged step** | «Stopped» needs a start. A goal never progressed is covered by the step-line rules |
| **D2** | N: how many days without a logged step | **14 days** | Long enough not to flag an ordinary week; the same as the step window's default. Alternatives: 7 (C0's review cadence) or 30 |
| **D3** | Its place in the precedence | **After the two journey rules, before the two goal step-line rules** — on Today and within one goal | It rests on logged activity, which is more specific than the shape of the step lines |
| **D4** | The day of the last step | **The phone's current calendar day of `last_step_at`**, as C1 already does for `updated_at` | No `local_day` is stored for progress. A change of time zone can move it by one day, and only near the N-day boundary. Storing a day would need a migration; not proposed |
| **D5** | `last-progress` unread or incomplete | **Rev. 2 (owner's review):** each goal is evaluated or unevaluated (§5). Today: no goal rule at all unless every active goal is evaluated. My goals: an unevaluated goal shows no state. A failed read is never «no progress» | Never a lower point in place of one the screen could not see; a partial answer cannot pick the wrong goal |
| **D6** | Wording | Describe the record: «Last progress logged on this goal: {date}. None since.» Never «you stopped» | C1's tone rule; checked in all 12 languages |

## 7. Tests and acceptance

**Unit** (pure `friction.ts`, the clock and the day converter as inputs):
- the four conditions, each one alone failing it;
- **calendar days:** 13 days → no; 14 → yes; a step at 23:59 local and «today» at 00:01 the next day → 1 day; in a
  non-UTC zone (e.g. UTC+3), a step logged at 22:30Z is the next local day, and the count uses it;
- a correction after the last step does not reset the count (the read already excludes corrections);
- a reached π goal, a done goal and a goal never progressed → no;
- one state per goal (beats `steps_none_ticked` / `no_steps` for the same goal);
- Today's precedence across all five rules;
- **D5:**
  - `last-progress` failed or in the wrong shape → no goal rule on Today; no state on any goal in My goals;
    the journey rules still shown;
  - **not in step (rev. 3):** an id only in `GET /goals` (a goal created between the reads), an id only in
    `last-progress` (deleted between them), or a duplicate row → no goal rule on Today **and no state on any goal**
    in My goals; the journey rules still shown;
  - in step, but one goal's `last_step_at` unreadable → that goal shows no state; no goal rule on Today; the other
    goals keep their states in My goals;
  - **the π contract (rev. 3):** `target_amount` `null` → no target; `0`, `−5`, `NaN`, `"100"` → unevaluated (never
    «no target»); `progress` negative or not a number → unevaluated;
  - the π condition is read from the goal (`target_amount`, `progress`), never from `last-progress`;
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
