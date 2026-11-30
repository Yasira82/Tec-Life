# C2 · Life Patterns «after a conversation» — design (rev. 1, 30 Nov 2026) — **for review, no code**

**Status: Draft, for the owner's review.** Approving it allows the PRs in §11, each with its own review. Merging and
deploying each need their own word.

**This file is the one reference for C2.** Later revisions edit this file; there is no second design document.

Plan: `tec-knowledge-base/audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md` §4 (C2) and §5 step 3. The
group rule is the owner's (28 Nov, KB #242). The method is already fixed in C0 (`after_conversation` in
`src/lib/life/observation.ts`).

## 1. The data today (read 30 Nov 2026, read-only, in tec-life-service's console)

The plan required the step-days distribution to be read before C2 is designed. It was read with the same rules as
`GET /admin/step-days-distribution` (30 days, one day per person, any answer counted, the owner left out, every
count under 5 hidden):

| | Result |
|---|---|
| People with at least one answered day in 30 days | **fewer than 5** (every count hidden) |
| People with 10 or more answered days | fewer than 5 |

The owner's own account, over 90 days (an estimate: the summary day was taken in UTC):

| | Days |
|---|---|
| Answered days | 2 |
| Days a summary was kept | 4 |
| Answered days immediately after a summary day | **0** |
| Other answered days | 2 (1 «done») |

**What this means.** C2 needs at least 5 independent days in **each** group (C0, fixed). Nobody, the owner included,
is near that, and will not be for weeks at best. So:
- the state almost everyone will see for a long time is **«not enough days yet»**, and it is designed first (§5);
- the comparison itself can be tested only with fixtures (unit and e2e), not in production, until real data exists;
- **nothing is generalised across people** (§8).

**Owner's direction (30 Nov, after the numbers):** record the decision and the numbers in the KB; design C2 with
«not enough» from the start; a **data-sufficiency gate** and an output that never claims more than the evidence
allows; the card's appearance not tied to a single day count only; and C2 must never judge the person for not
answering. It describes what the data allows; it does not grade anyone.

## 2. What C2 is, and what it is not

**One comparison, fixed in advance** (the plan's statistical rule: never search many comparisons and show the one
that differs). The method `after_conversation`:
- **`after`** = an answered day (any answer: done, partly, not yet) that is **the day immediately after** a day on
  which a summary was kept;
- **`other`** = every other answered day;
- **compared:** in each group, how many days were answered «done».

It says, at most: «on the days right after you kept a summary, you did your step on 4 of 5 days; on the other days,
on 2 of 6». It never says that the conversation **caused** anything, that one group is «better», or what the person
should do. It is a description of the person's own days.

**Not in C2:** any second comparison; any other kind of pattern; anything computed across people; any score, rank
or percentage; any AI.

## 3. Where the data comes from

All of it is already served; C2 adds no table.

| Data | Read | Note |
|---|---|---|
| Answered days | `GET /journey?days=60` (batch 1, item 4) — each entry's `days[]` | The person's own calendar day, as their phone sent it. 60 is the server's cap |
| Days a summary was kept | the same read — each entry's `created_at` | Converted to the **phone's** local day, `localDayKey(new Date(created_at))` |
| Permission | `DISCOVERIES` (batch 1, not grantable yet) | §7 |

- The BFF journey route forwards `days` (today it forwards nothing): one validated parameter, `1`–`60`, anything
  else 400 before the gateway is called.
- Entries exist only while JOURNEY is kept. JOURNEY off → no entries → nothing to compute (§5).
- A deleted summary takes its answered days with it, and its summary day stops counting; the next computation
  shows that at once (there is no stored result).

## 4. Deriving the groups (pure, `src/lib/life/patterns.ts`)

The groups are derived **here, from the records**, never passed in (C0).

1. **Answered days:** the union of every entry's `days[]` in the window. Several entries answered on one day are
   **one day**; its answer is the best of them (`DONE` > `PARTLY` > `NOT_YET`). An unreadable day or answer is
   dropped (as C1 does), never guessed.
2. **Summary days:** the set of local days of every kept entry's `created_at`. Unreadable → dropped.
3. **Group of an answered day D:** `after` if `D − 1 day` is a summary day; otherwise `other`. A summary and an
   answer on the same day: that day is `other` (it is not the day after).
4. **Done count per group:** days whose answer is `DONE`. `PARTLY` is not done; days with no answer are not counted.
5. **Days are compared as calendar dates** (`YYYY-MM-DD`, `Date.UTC` arithmetic), so a time zone cannot move a day
   from one group to the other.

Edge cases with their own tests: same-day summary and answer · several answers on one day · no summary at all
(everything `other`) · a summary on the last day of the window · an answer a day ahead (the phone's +1 the server
accepts) · `PARTLY` stays in its group, not done.

## 5. The data-sufficiency gate, and every state the screen can be in

The screen is in exactly one state. Each is decided from the records just read; nothing is kept between visits.

| State | When | What is shown |
|---|---|---|
| **off** | `DISCOVERIES` not granted | Nothing in My mirror. The switch in Me explains it (§7) |
| **journey off** | JOURNEY not kept | Nothing (there are no records to read). Me says that Patterns need the journey kept |
| **unknown** | the journey read failed, or its shape is wrong | **Nothing.** An unread journey is never «not enough» and never a result: unknown is neither positive nor negative evidence |
| **not enough** | read fine, but the gate (below) is not passed | One quiet line (D3) |
| **preliminary** | the gate is passed | The comparison, labelled «ملاحظة أولية» (§6) |

**The gate.** The comparison is shown only when **all** of these hold. The day count is necessary, not sufficient
(owner: not one fixed number only):
1. **C0's floor:** at least **5 independent days in each group** (fixed in C0, not a parameter);
2. **the `after` days come from at least 5 different summary days.** This follows from the rule (each summary day
   gives at most one `after` day), and it is tested so that a future change to the rule cannot break it silently;
3. **the window holds the whole comparison:** the answered days span at least **14 calendar days** from the first
   to the last (D2). Five busy days in one week say little about the person's days;
4. **the read is complete:** the journey answers at most 500 entries and does not say when it stopped there. So
   500 entries or more returned → older entries may be missing → the state is **unknown**, not a smaller
   comparison.

If any one fails → **not enough**. The screen never says which condition failed as a target to reach (§5.1).

### 5.1 «Not enough» must not judge or push

- It never shows the person's own counts against the threshold («2 of 5 days») and never a progress bar. A count
  to reach turns a description into a target, and a missing day into a failure.
- It never says «you did not answer», «only», «yet again», or anything that reads as a grade.
- It says what the comparison needs, in general terms, and that the days themselves are fine as they are
  (wording in §9; D3 offers to show nothing instead).

## 6. Confidence-aware output — inside C0, never a number

C0 forbids a numeric confidence. «Confidence-aware» here means **what the words are allowed to claim**, fixed per
state:

| State (C0 `display_readiness`) | Allowed | Never |
|---|---|---|
| `not_enough` (not shown as an observation) | that a comparison needs more days of both kinds | any count, any direction, any hint of a result |
| `preliminary` | the two counts as counts («4 of 5 days», «2 of 6 days»), the period, «ملاحظة أولية» | a percentage, «more», «better», «because», «helps», a recommendation, a trend |

- **Equal or close counts are shown as they are.** No wording reads a difference into them; no threshold of
  «significant» exists, because 5–10 days cannot carry one.
- **«How do we know this?»** opens: the rule in plain words; the two groups' days, each date in the screen's digits
  with its answer; the summary days they follow; the period; when it is checked again (`review_at`, per
  computation, C0).
- **One card at most** in My mirror. No notification; nothing on Today.

## 7. `DISCOVERIES` — the permission, and what it holds

- **It holds nothing.** C2 computes in the browser from the journey it has just read; no result, count or date is
  stored anywhere. The consent is the permission to compute and show.
- **Off unless turned on.** No row = no (as every Life consent). A switch in Me, in the same group as «your words
  return», with one sentence on what it does.
- **Backend PR:** remove `DISCOVERIES` from `NOT_YET_GRANTABLE`, with the checked SQL step batch 1 §3.5 requires
  for a rollback after a grant. Granting and withdrawing are audited, as every consent change. Withdrawing removes
  the card at once (the next render reads the consent).
- **Purge and erasure:** only the consent row, which they already delete. Nothing else exists.

## 8. Generalising across people — not now

- C2 computes **one person's days, for that person only**. Nothing about one person is compared with anyone else's.
- No claim about «Life users» or «conversations help» is made from C2, in the app or in the KB, until the sample is
  reviewed.
- **Tracking the sample:** a small separate PR gives the owner the step-days distribution report in Life, through
  the existing audited endpoint (BFF + an admin reading, like «outcomes»). Revisit point (D5): when 5 or more people
  have 10+ answered days in 30, the sample is reviewed before C2 is opened beyond the redesign. That is a review,
  not an automatic launch.

## 9. Words (12 languages, Arabic and English shown here)

| Key | Arabic | English |
|---|---|---|
| title | لاحظنا في أيامك | Noticed in your days |
| preliminary label | ملاحظة أولية | First observation |
| after | في الأيام اللي بعد ما حفظت خلاصة مباشرة: عملت خطوتك {d} من {n} أيام. | On the days right after you kept a summary: you did your step on {d} of {n} days. |
| other | في باقي الأيام: {d} من {n} أيام. | On the other days: {d} of {n} days. |
| caution | مقارنة بين أيامك فقط — لا تقول إن الحديث هو السبب. | A comparison of your days only — it does not say the conversation is the reason. |
| not enough | المقارنة تحتاج أيامًا من النوعين على مدى أسبوعين على الأقل. أيامك كما هي، ولا شيء مطلوب منك. | The comparison needs days of both kinds over at least two weeks. Your days are fine as they are; nothing is asked of you. |
| review | تُحسب من جديد في كل زيارة. | Worked out again on every visit. |

Checked in all 12 languages for: no judgement, no «should», no percentage, the caution present.

## 10. Tests and acceptance

**Unit (`patterns.ts`, pure, the clock and the day converter as inputs):**
- each grouping rule and every edge case in §4;
- the gate: each of its four conditions failing alone → not enough; all passing → preliminary;
- 4 days in a group → not enough, 5 → passes that condition;
- a time zone (UTC+3) cannot move a day between groups;
- the observation passes C0 (`makeObservation`, `canShow`, groups counted from the records).

**State tests:** off · journey off · unknown (failed read, wrong shape, the 500 cap hit) · not enough · preliminary,
each with what is and is not on screen. The unknown state shows nothing, never «not enough».

**Copy:** 12 languages; no counts in «not enough»; no percentage anywhere; no forbidden words.

**BFF:** `days` validated (1–60, anything else 400, nothing forwarded); the session is the owner.

**Backend:** `DISCOVERIES` grantable, audited, withdrawn → refused reads; the rollback step.

**E2E (redesign suite, Arabic, Pi Browser width):** not enough · preliminary from fixtures · 44×44 · nothing
sideways.

**In production (owner's phone):** with today's data, only **off**, **not enough** and the switch can be seen. That
is said plainly in the PR; the comparison is verified by fixtures until real days exist.

## 11. Order and approvals

1. KB record of the numbers and this direction (session 69 §9).
2. This design → the owner's review → approval.
3. **Backend PR:** `DISCOVERIES` grantable + the rollback step.
4. **Frontend PR:** `patterns.ts`, the BFF `days`, the card in My mirror, the switch in Me, copy, tests.
5. **Separate small PR:** the distribution report in Life (§8).

**Rollback:** revert the frontend PR (nothing is stored). The backend step is reversed by the checked SQL step.

## 12. Decisions for the owner

| # | Question | Recommendation | Why |
|---|---|---|---|
| **D1** | The window | **60 days**, the server's cap | The longest the data allows; 30 would rarely reach 5 + 5 |
| **D2** | The span condition | **At least 14 calendar days** from the first to the last answered day | Not one number only: five days in one week say little |
| **D3** | What «not enough» shows | **One quiet line, no counts** (§9) | Says the feature exists without a target to reach. The alternative is to show nothing at all |
| **D4** | Where the switch lives | **Me, beside «your words return»** | One place for what Life may compute and show back |
| **D5** | The revisit point for a wider launch | **5 or more people with 10+ answered days in 30**, then a review | A floor to look again, never an automatic launch |
