# C1 · «Steps not followed up» waits one calendar day — design (rev. 2, 12 Dec 2026) — [Draft]

**Revision 2:** §3 now states that the wait belongs to `steps_none_ticked` alone and that `progress_stopped` comes
before it. A test pins that order. Both come from the review discussion before the formal review.

**Status: [Draft].** The owner chose the direction on 12 Dec 2026 («ابدأ»). The change is in this PR. It needs
the reviewer's review and the owner's approval before it is merged. Merging and deploying each need their own
word.

An amendment to C1 — Life Friction. The rule is in `src/lib/life/friction.ts` (Tec-Life #144) and the plan is
`tec-knowledge-base/audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md` §4 C1. One rule changes:
`steps_none_ticked`. The other four are untouched.

## 1. What was seen

The owner's phone, 12 Dec 2026, 4:18 – 4:20 local time:
- a coach proposal «أول صيام يوم الاثنين الجاي» was added to My goals;
- two minutes later the goal showed «خطوات بلا متابعة» (steps not followed up).

The goal's one step is for next Monday, so it could not have been ticked on the day it was made.

## 2. Why the current rule does this

`steps_none_ticked` holds for an ACTIVE goal with step lines, none ticked. It looks at no date. A goal created
with steps therefore takes the state the moment it exists. The rule is followed exactly as written; the rule is
what is wrong for a new goal.

## 3. The change

`steps_none_ticked` also needs the goal's **last change** (`updated_at`) to be on a calendar day **before today**,
both days on the phone's calendar (`localDayKey`). On the day of the last change it gives no state. From the next
calendar day the rule reads the goal as before.

- **Why the last change, not the creation date.** `updated_at` is already the day this rule's record carries
  (owner review of #144). It is also the only date that moves when the steps are written or rewritten. An old goal
  given its first steps today has had no day to follow them either, so it waits too.
- **The cost of that choice.** Any change moves `updated_at`, a title edit included. A goal whose title is edited
  today waits until tomorrow. The person changed the goal today, so this is accepted.
- **A change dated after today** (a phone clock behind the server's) gives no state. This is not a guess about the
  goal.
- **Calendar days, not 24 hours.** A goal changed at 23:50 yesterday is read at 00:10 today. This is the same
  boundary C1-advanced uses (`docs/C1_ADVANCED_DESIGN.md` §3, condition 4).

**Unchanged:**
- `no_steps` still holds on the day of the change. «No steps» invites the person to write one, which is useful
  from the first minute, and a goal without steps has nothing to follow.
- `not_yet_3_in_a_row`, `measure_without_followup` and `progress_stopped` are unchanged.
- **The wait belongs to `steps_none_ticked` alone. It is not a wait for every friction state.** Within one goal,
  `goalFriction` reads `progress_stopped` first, before the wait. `progress_stopped` counts from the last logged
  step, not from the goal's last change. A goal changed today whose last step was 20 days ago therefore still
  shows «progress stopped» today, because changing a goal is not progress. A test pins this order:
  `friction-progress.test.ts`, «the one-day wait of steps_none_ticked does not delay progress_stopped».
- The precedence and Today's single point are unchanged. A new goal cannot take Today's point through this rule;
  an older goal still can.

## 4. C0

The point is still built through `makeObservation` and shown only through `canShow`. The method text that «How do
we know this?» shows now states the added condition, in all 12 languages (`friction-copy.ts`, `method.steps_none_ticked`).
The badge and state words are unchanged.

No new data is read or stored, and nothing is sent anywhere. Nothing changes in the backend.

## 5. Tests (`src/__tests__/friction.test.ts`)

- A goal made today has no state. The same goal changed yesterday has `steps_none_ticked`.
- An old goal with its steps rewritten today has no state.
- A change dated tomorrow has no state.
- The day boundary is calendar days: changed at 23:50, shown at 00:10.
- `no_steps` on a goal made today still holds.
- One ticked step gives no state, on any day.
- Today: a new goal alone gives no point; with an older goal, the older one takes the point.
- `friction-progress.test.ts`: a goal changed today, with its last step 20 days ago, gives `progress_stopped`.

**Negative control.** With the new line removed, 4 of these tests fail. They are the tests that depend on the
wait; the other three hold either way.

## 6. Not in this change

- Storing when steps were written, or when a state was first seen. That would be a separate decision (C1 keeps no
  first-seen date).
- A longer wait. One calendar day is the smallest wait that removes what was seen in §1. A step planned for a day
  further ahead is still read the day after the goal's change. Planned dates are not stored.
- The KB plan (§4 C1). It is updated in the session record once this is merged.
