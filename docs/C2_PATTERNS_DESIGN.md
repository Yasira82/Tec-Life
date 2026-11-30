# C2 · Life Patterns «after a conversation» — design (rev. 5, 30 Nov 2026) — **Design Approved** (owner, 30 Nov)

**Status: Design Approved (owner, 30 Nov 2026), on rev. 5.** The approval covers the design only: it allows the
backend PR. The backend merge needs its own review; the frontend PR waits for the backend's approval; the
distribution-report PR is separate; every production deploy needs its own word.

**Conditions the owner set for the backend PR's review:**
- `kept_day` is validated **on the server** by the same rules as a step day, and the client cannot change it after
  the summary is kept;
- the two reads of §3.1 run inside **one PostgreSQL transaction at `REPEATABLE READ`**, not as two consecutive
  queries.
- (rev. 5.1) the two refusal codes reach the screen unchanged through the gateway and the BFF. Checked in the code
  (`main`): the gateway's proxy (`tec-api-gateway/src/modules/proxy/proxy.service.ts`) does not handle the response
  itself, and its `onProxyRes` only logs, so the body is passed through; the Life BFF (`forwardLife`) returns the
  gateway's body and status as they are. The frontend PR tests the BFF with both codes.

**Rev. 5.1 (for the owner's review; the backend does not start before it is settled):** how the screens know
whether DISCOVERIES is on (§3.2). The approved design had two states, «off» and «journey off», and a switch in Me,
but no way to read the switch's state, and it treated every 403 as «unknown».

**Revision 2** follows the owner's review of rev. 1, which approved the direction and D1–D5 in principle (D4 with
the switch's optional nature stated, D5 as a review point only), with one **blocking** change:
- **Completeness must be stated by the API contract, never inferred from a count** (§3.1, §5 condition 4). Rev. 1
  read «fewer than 500 entries» as a complete read. The code shows it is not even guaranteed today: the 500 limit is
  enforced at write time by a count followed by a create, with no lock, so two saves at 499 can make 501, and the
  read then silently drops the oldest. And the entries and their step days are read in two separate queries.
- **Data minimisation and retention** (§3.1, §7): the read C2 uses carries only what C2 needs, and turning
  `DISCOVERIES` on changes no retention.

**Revision 3** follows the owner's review of rev. 2, which approved D1–D6 (D6: the new minimal read) and asked for
one change before the final approval:
- **The read covers only what the comparison needs** (§3.1). Rev. 2 returned every kept summary of the person's
  whole history, so a person with more than 2000 old summaries would get `complete: false` even when the 60 days
  needed were small and complete. Now both lists are bounded to the window, the summaries including the day before
  it starts (it can put the window's first day in `after`), and the safety cap applies to that bounded data only.
- **D2 is stated exactly:** a **difference** of at least 14 days between the first and the last answered day
  (§5, §12).

**Revision 4** follows the owner's review of rev. 3, which approved the bounded read, the UTC margin, the cap per
list, `REPEATABLE READ`, D2 and D6, and asked for one more thing to be settled first: **what «a summary's day» means
historically** (§4.1).
- The code was checked: a journey entry stores **no time zone and no local day**, only `created_at`. So the day a
  summary was kept **cannot be recovered** from today's data, and the design no longer claims it can. Converting
  `created_at` with the phone's *current* zone (rev. 1–3) can move a summary by a day after a trip.
- **D7 (new):** store the phone's day when a summary is kept, as B2 already does for its events (the owner's B2 D6).
  Summaries kept before that have **no known day**: the answered days they could affect are **left out of both
  groups**, and the screen says how many. Nothing is guessed.
- The answered days were already safe: each is stored as the phone's day **at the moment of the answer**.
- **The window:** the comparison uses exactly the server's window and the phone never cuts it again, so no answered
  day inside it is dropped (§4.1).

**Revision 5** follows the owner's review of rev. 4, which approved D7 and the architecture, and asked for the
window's edges to be exact:
- **Cardinality:** rev. 4's `UTC date − N` with `day >= window_start` held N + 1 dates (N + 2 with a phone a day
  ahead). The window is now **exactly 60 calendar dates, today (the server's UTC date) included** (§3.1).
- **An upper bound:** every list now has one. No answer after today is read, and no summary that could only affect
  a day outside the window. The summary kept the day before the window starts is still read.
- **The read takes no parameter.** D1 fixed the window at 60, so `days` is removed: one window, one definition, and
  nothing to validate.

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

C2 adds no table and stores no result. It needs **one new read** (§3.1), because the existing journey read can
state neither completeness nor minimisation, and **one new field** on a kept summary, its day (`kept_day`, D7,
§4.1).

| Data | Source | Note |
|---|---|---|
| Answered days | `life_step_days` (`day`, `answer`) of the person's kept entries, in the window | The person's own calendar day, as their phone sent it |
| Days a summary was kept | `life_journey_entries.kept_day` (new, D7): the phone's day **when it was kept** | A summary kept before D7 has none: its day is **unknown** (§4.1) |
| Permission | `DISCOVERIES` (batch 1, not grantable yet) + `JOURNEY` kept | Both checked **on the server** (§3.1) |

- Entries exist only while JOURNEY is kept. JOURNEY off → nothing to compute (§5).
- A deleted summary takes its answered days with it, and its summary day stops counting; the next computation
  shows that at once (there is no stored result).

### 3.1 The read: `GET /identity/life/patterns/days` (new, read-only, no parameters)

**Why not the existing `GET /journey?days=60`:**
- it cannot say whether it is complete: it takes at most 500 entries and says nothing when it stops there, and the
  500 limit itself is not guaranteed at write time (no lock between the count and the create);
- its two queries (entries, then step days) are not one snapshot;
- it carries every summary's text (problem, understanding, step, what helped…), which C2 does not need.

**The contract:**

```
GET /identity/life/patterns/days                any query string → 400 (no parameter exists)
→ 200 { complete: true,
        window_start: "YYYY-MM-DD",               the first day of the window (included)
        window_end:   "YYYY-MM-DD",               the last day of the window (included) = today, the server's UTC date
        summaries: [{ id, kept_day, created_at }], EVERY kept entry in the bounds below, no text
                                                   (kept_day "YYYY-MM-DD" or null; created_at only when kept_day is null)
        answered:  [{ entry_id, day, answer }] }  EVERY step answer of the caller's kept entries in the window
→ 403 { code: "DISCOVERIES_OFF" } | { code: "JOURNEY_OFF" }   the server enforces the permission (P6); §3.2
```

**The window (rev. 5): exactly 60 calendar dates, today included.**

```
T            = the server's UTC date when the read runs
window_end   = T                       (included)
window_start = T − 59 days             (included)          →  window_end − window_start + 1 = 60 dates
```

Example: on 30 Nov 2026, the window is **2 Oct → 30 Nov**: 60 dates.

**The bounds: only what the comparison needs, below AND above.**

| List | Read | Why these edges |
|---|---|---|
| `answered` | `window_start <= day <= window_end` | The comparison's days, nothing else. The step's entry may be older than the window, and is not required to be in `summaries` |
| `summaries`, day known | `window_start − 1 <= kept_day <= window_end − 1` | A summary can only put the **next** day in `after`. So the day before the window is needed (it can make `window_start` an `after` day), and a summary kept on `window_end` cannot affect any day in the window |
| `summaries`, day unknown (kept before D7) | `created_at` in `[ (window_start − 2) 00:00Z , (window_end + 1) 00:00Z )` | Its local day was `u − 1`, `u` or `u + 1` (`u` = its UTC day, every zone from UTC−12 to UTC+14). It can make an answered day `D` ambiguous when `u ∈ {D − 2, D − 1, D}` (§4.1). For `D` in the window, that is `u` from `window_start − 2` to `window_end` |

- A known day is bounded by the day itself, never by its instant: the server accepts a day within ±1 of its UTC
  date at any hour, so an instant bound could miss it.
- **Nothing outside these bounds is read:** no answered day before `window_start` or after `window_end`, and no
  summary older or newer than the edges above. A history of thousands of old summaries changes nothing.
- **A phone a day ahead:** the server accepts `T + 1` as an answer day (a phone already past midnight). Such an
  answer is **outside today's window** (after `window_end`) and enters the window when the server's date reaches it,
  within 14 hours at most. It is never lost and never counted early. This is said in §4.1.
- On 30 Nov 2026: `answered` 2 Oct → 30 Nov; known summaries 1 Oct → 29 Nov; unknown summaries with `created_at`
  from 30 Sep 00:00Z up to, not including, 1 Dec 00:00Z.

**Completeness:**
- **`complete` is a promise of the contract,** not a count. The server reads both bounded lists in **one
  transaction** (`REPEATABLE READ`, so both come from the same snapshot).
- **The safety cap,** `PATTERN_READ_MAX = 2000`, applies to **each bounded list**, read as cap + 1. If either list
  goes over it, the server returns `complete: false` with **both lists empty**. It never returns a partial list
  labelled complete. (Within the window's 60 dates, 2000 is far beyond what a person can produce: the cap is there to bound
  the work, not to be reached.)
- **The screen trusts only `complete === true`.** `false`, a missing field (an older backend), any other value or
  any shape error → **unknown** (§5), which shows nothing.
- **Minimal:** ids, instants, days and answers only. No summary text, no step text, no measure, no feeling, no
  goal. The screen opens the records it cites through the existing journey screen.
- **Owner only:** the caller from the verified token (P6); no parameter names anyone else. Reads of the caller's own
  records are not audited, as every other own read in Life.
- **BFF:** `GET /api/bff/life/patterns/days`, GET only, forwards no query string (any query → 400, nothing
  forwarded).

### 3.2 The switch's state, and the two refusals (rev. 5.1)

**What exists today (checked in tec-life-service, `main`):**
- `GET /consent` returns every category **except** `WORDS_RETURN` and `DISCOVERIES` (`OWN_SCREEN_CATEGORIES`).
  That was B2's decision (B2 §3.2): both privacy screens, the current design included, draw one switch for every
  category the server returns. Returning DISCOVERIES there would show a raw switch on the current design, or one
  under «what TEC AI may read». Reusing it means changing the current design's privacy screen, which stays
  untouched.
- No other route returns DISCOVERIES' state. The one precedent is B2's own read, `GET /words/settings` → `granted`.

**So, one small read, as B2 did:**

```
GET /identity/life/patterns/settings     any query string → 400
→ 200 { granted: boolean }               the caller's DISCOVERIES consent; no row = false
```

- It needs only a signed-in caller: neither DISCOVERIES nor JOURNEY. It reads one consent row and nothing else.
- **Writing stays where it is:** `PUT /consent` with `{ DISCOVERIES: true | false }`, audited as every consent
  change.
- BFF: `GET /api/bff/life/patterns/settings`, GET only, no query string forwarded.

**The data read's two refusals carry a stable code**, so a refusal is never confused with an error:

```
GET /identity/life/patterns/days
→ 403 { code: "DISCOVERIES_OFF" }        DISCOVERIES is not granted (checked first)
→ 403 { code: "JOURNEY_OFF" }            JOURNEY is not kept
```

**How the screen reads them** (replacing rev. 5's «a 403 → unknown»):

| Response | State (§5) |
|---|---|
| 403 with exactly `DISCOVERIES_OFF` | **off** |
| 403 with exactly `JOURNEY_OFF` | **journey off** |
| any other 403, a 401, a 5xx, a network error, a missing or unknown `code` | **unknown** (shows nothing) |
| 200 | read as §3.1 (`complete === true` or unknown) |

- A refusal is decided on the server, inside the same transaction as the read, so a switch turned off at that
  moment is never read as data.
- The Me switch reads `GET /patterns/settings`; it never calls the days read to learn its own state.

## 4. Deriving the groups (pure, `src/lib/life/patterns.ts`)

The groups are derived **here, from the records**, never passed in (C0).

1. **Answered days:** the union of every entry's `days[]` in the window. Several entries answered on one day are
   **one day**; its answer is the best of them (`DONE` > `PARTLY` > `NOT_YET`). An unreadable day or answer is
   dropped (as C1 does), never guessed.
2. **Summary days:** the `kept_day` of every kept entry that has one. Entries without one are **unknown-day
   summaries** (§4.1). An unreadable value is treated as unknown, never dropped silently.
3. **Group of an answered day D:**
   - `after` if `D − 1 day` is a known summary day;
   - otherwise **left out** if an unknown-day summary could fall on `D − 1` (§4.1);
   - otherwise `other`.

   A summary and an answer on the same day: that day is `other` (it is not the day after).
4. **Done count per group:** days whose answer is `DONE`. `PARTLY` is not done; days with no answer are not counted.
5. **Days are compared as calendar dates** (`YYYY-MM-DD`, `Date.UTC` arithmetic), so a time zone cannot move a day
   from one group to the other.

### 4.1 Days and time zones — what is known, and what is not

**What a day means:**

| Record | Its day | Stored? | A later time-zone change |
|---|---|---|---|
| A step answer | the phone's calendar day **when it was answered** | yes, `life_step_days.day` | moves nothing |
| A summary kept after D7 | the phone's calendar day **when it was kept** | yes, `kept_day` (new) | moves nothing |
| A summary kept before D7 | **unknown**: only the instant `created_at` was stored, with no zone | no | — |

**The phone's current zone is never used to interpret a past record.** There is no fallback that converts
`created_at` with today's zone and calls it the day it was kept.

**An unknown-day summary:**
- Its local day was one of `u − 1`, `u` or `u + 1`, where `u` is the UTC day of its `created_at`. That is the full
  range of zones, UTC−12 to UTC+14.
- So it **could** put in `after` an answered day `D` with `u ∈ {D − 2, D − 1, D}`.
- Such a day is **ambiguous**:
  - it is left out of **both** groups;
  - its count is shown under «How do we know this?» («{n} days not counted: the day a summary was kept before
    {date} is not known»);
  - it never counts towards the gate.
- A day that a **known** summary already puts in `after` stays in `after`: that fact holds whatever the unknown one
  was.
- Unknown-day summaries leave the 60-day window by themselves, within about two months of D7.

**The window and the phone's calendar:**
- The window is **exactly 60 calendar dates**, `window_start` to `window_end` included, with `window_end` = the
  server's UTC date (§3.1). The answered days are the phone's days, stored within ±1 of the UTC date when they were
  answered.
- **The comparison's period is exactly the server's window:** every answered day the server returns is used, and
  the phone never cuts it again with its own «today − 59». So no day inside the window is dropped.
- **A phone ahead of UTC** (past midnight while the server's date is still the day before) can store an answer for
  `window_end + 1`. It is outside today's window, not lost: it is read once the server's date reaches it (14 hours
  at most). **A phone behind UTC** has every one of its days inside the window as usual.
- The screen never says «the last 60 days». It shows the actual first and last day used.

**What can still be off** (said in «How do we know this?» and in §6):
- A phone whose clock or zone was wrong when it answered or kept a summary. The server accepts a day within ±1 of
  its UTC date and cannot check the rest.
- «The day after» is calendar days, not hours: a summary at 23:50 and an answer at 00:10 are one day apart.

**Keeping a summary (backend, D7):**
- `POST /journey` takes `kept_day` (YYYY-MM-DD), validated exactly as a step day (a real date, within ±1 of the
  server's UTC date).
- It is **optional** in the contract: a summary sent without it (an older screen still open) is **kept**, with
  `kept_day` null, i.e. unknown. A missing day must never cost the person their summary.
- An invalid `kept_day` is a 400, as for a step answer.
- The redesign's screen always sends it, read **at the tap** (as B2).
- `kept_day` is never changed afterwards.

Edge cases with their own tests: same-day summary and answer · several answers on one day · no summary at all
(everything `other`) · a summary on the last day of the window · an answer a day ahead (the phone's +1 the server
accepts) · `PARTLY` stays in its group, not done.

## 5. The data-sufficiency gate, and every state the screen can be in

The screen is in exactly one state. Each is decided from the records just read; nothing is kept between visits.

| State | When | What is shown |
|---|---|---|
| **off** | `DISCOVERIES` not granted: `GET /patterns/settings` → `granted: false`, or the days read → `DISCOVERIES_OFF` (§3.2) | Nothing in My mirror. The switch in Me explains it (§7) |
| **journey off** | JOURNEY not kept | Nothing (there are no records to read). Me says that Patterns need the journey kept |
| **unknown** | the read failed (any refusal other than the two coded ones of §3.2), its shape is wrong, or it is not `complete: true` | **Nothing.** An unread or partly read journey is never «not enough» and never a result: unknown is neither positive nor negative evidence |
| **not enough** | read fine, but the gate (below) is not passed | One quiet line (D3) |
| **preliminary** | the gate is passed | The comparison, labelled «ملاحظة أولية» (§6) |

**The gate.** The comparison is shown only when **all** of these hold. The day count is necessary, not sufficient
(owner: not one fixed number only):
1. **C0's floor:** at least **5 independent days in each group** (fixed in C0, not a parameter);
2. **the `after` days come from at least 5 different summary days.** This follows from the rule (each summary day
   gives at most one `after` day), and it is tested so that a future change to the rule cannot break it silently;
3. **the window holds the whole comparison:** the **difference** between the last and the first answered day is
   at least **14 days**, as calendar dates (`Date.UTC` of each `YYYY-MM-DD`, ÷ 86 400 000). Example: first 1 Nov,
   last 15 Nov → 14 → holds; last 14 Nov → 13 → does not (D2). Five busy days in one week say little about the
   person's days;
4. **the read is complete:** `complete === true` in the response (§3.1). Anything else is **unknown**, not
   «not enough» and not a smaller comparison. The screen never infers completeness from a count.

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

- **It holds nothing.** C2 computes in the browser from the read it has just made; no result, count or date is
  stored anywhere, on the server or the phone. The consent is the permission to read the days and show the
  comparison.
- **It changes no retention.** Turning it on writes only the consent row. `kept_day` (D7) is stored with **every**
  summary kept from now on, whether or not DISCOVERIES is on: one calendar date, of the same kind as the step-answer
  days already stored. It lives and dies with its summary (deleted with it, by withdrawing JOURNEY, by purge and by
  erasure), and adds no new record. The records it reads are the journey's
  own, kept and deleted exactly as today (deleting a summary, withdrawing JOURNEY, purge, erasure). Turning it off
  deletes nothing extra, because nothing extra exists.
- **The read carries only what C2 needs** (§3.1): no text of any kind.
- **Off unless turned on, and optional** (owner, rev. 1 review). No row = no (as every Life consent). A switch in Me,
  beside «your words return», saying what it does and that Life works the same without it.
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
- the span (D2): a difference of 13 days → not enough, 14 → holds;
- a summary instant before the window's day − 1 (as the server's margin may return) changes no group;
- 4 days in a group → not enough, 5 → passes that condition;
- a time zone (UTC+3) cannot move a day between groups;
- the observation passes C0 (`makeObservation`, `canShow`, groups counted from the records).

**State tests:** off · journey off · unknown (failed read, wrong shape, the 500 cap hit) · not enough · preliminary,
each with what is and is not on screen. The unknown state shows nothing, never «not enough».

**Copy:** 12 languages; no counts in «not enough»; no percentage anywhere; no forbidden words.

**BFF:** no query string (any → 400, nothing forwarded); the session is the owner; GET only.

**Backend:**
- `DISCOVERIES` grantable, audited; the rollback step.
- The read (§3.1): 403 without JOURNEY, 403 without DISCOVERIES; any query string → 400 (no parameter exists, rev. 5); only the caller's records; no text
  field in the response (a test lists the keys); `complete: true` with every summary and every answer in the bounds
  (real Postgres).
- **The bounds (rev. 3, owner's four tests), on real Postgres:**
  1. a summary kept on the day before the window starts is returned, and on the phone it puts the window's first
     answered day in `after`; tested at the bound's edge in UTC−12 and UTC+14 (one second inside is returned, one
     second outside is not);
  2. more than 2000 old summaries outside the bounds → `complete: true`, and none of them is returned;
  3. more than 2000 rows **inside** the bounds (in either list) → `complete: false` and both lists empty;
  4. both lists come from one snapshot: a summary deleted (with its answers) by a concurrent transaction while the
     read is open appears in both lists or in neither, never in one only.
- (rev. 5) the read takes no parameter: `?days=…` or any other query → 400.

**Days and time zones (§4.1, owner's rev. 3 review):**
- a step answered in UTC+2, then the phone moved to UTC+5: the day does not move (it is stored);
- a summary kept with `kept_day`, then the phone moved: its day does not move;
- a summary with no `kept_day`: no conversion with the current zone happens anywhere (a test fails if
  `created_at` is converted for grouping); the days `u`, `u + 1`, `u + 2` are left out of both groups; `u + 3` is
  not;
- an ambiguous day that a known summary already puts in `after` stays in `after`;
- the count of days left out is shown, and never enters the gate;
- **The window's cardinality and edges (rev. 5), with a fixed clock of `2026-11-30T12:00Z`:**
  - `window_start = 2026-10-02`, `window_end = 2026-11-30`, and exactly 60 distinct dates between them;
  - answered `2026-10-02` and `2026-11-30` are returned; `2026-10-01` and `2026-12-01` (a phone a day ahead) are
    not;
  - with the clock at `2026-11-30T23:59:59Z` and at `2026-12-01T00:00:00Z`, both edges move by exactly one day, and
    the `2026-12-01` answer now enters;
  - the phone, in UTC+14 at 00:30 local and in UTC−12 at 23:30 local, uses every returned day and cuts none;
- **the summary bounds, above and below:**
  - known: `kept_day` `2026-10-01` (the day before the window) is returned, stored at any UTC hour, and makes
    `2026-10-02` an `after` day; `2026-09-30` is not returned; `2026-11-29` is returned; `2026-11-30` is not (it
    could only affect `2026-12-01`, outside the window);
  - unknown: `created_at` `2026-09-30T00:00:00Z` is returned, `2026-09-29T23:59:59Z` is not;
    `2026-11-30T23:59:59Z` is returned, `2026-12-01T00:00:00Z` is not;
- **no day outside the window enters the comparison or D2's span:** a stored answer outside the bounds, put there by
  a fixture, changes neither the groups nor the span;
- any query string → 400;
- `POST /journey`: a valid `kept_day` stored; none → kept with null; an invalid one → 400, nothing kept.

**Frontend, completeness:** `complete` false, missing, `"true"`, `1` → unknown; only `true` with a valid shape is
read. **Refusals (rev. 5.1):** `DISCOVERIES_OFF` → off; `JOURNEY_OFF` → journey off; a 403 with no code, another
code or a malformed body → unknown; 401 and 5xx → unknown.

**Settings read (rev. 5.1):** no row → `granted: false`; granted → `true`; withdrawn → `false`; works with JOURNEY
off; any query → 400; only the caller's row.

**E2E (redesign suite, Arabic, Pi Browser width):** not enough · preliminary from fixtures · 44×44 · nothing
sideways.

**In production (owner's phone):** with today's data, only **off**, **not enough** and the switch can be seen. That
is said plainly in the PR; the comparison is verified by fixtures until real days exist.

## 11. Order and approvals

1. KB record of the numbers and this direction (session 69 §9).
2. This design → the owner's review → approval.
3. **Backend PR:** `DISCOVERIES` grantable + the rollback step + the read of §3.1 + the settings read and the two
   coded refusals of §3.2 (rev. 5.1) + `kept_day` (D7): **one
   migration**, a nullable `DATE` column, additive (`ADD COLUMN IF NOT EXISTS`), with no backfill. Nothing is
   inferred for past entries.
4. **Frontend PR:** `patterns.ts`, the BFF route, the card in My mirror, the switch in Me, copy, tests.
5. **Separate small PR:** the distribution report in Life (§8).

**Rollback:** revert the frontend PR (nothing is stored by C2). The consent step is reversed by the checked SQL
step. The `kept_day` column may stay: it is read by nothing else.

## 12. Decisions for the owner

**Approved (owner, 30 Nov):** D1 · D2 · D3 · D5 as recommended (rev. 1); D4 with the switch's optional nature stated
(§7); **D6: the new minimal read** (rev. 2). D5 is a review point only, never a launch gate or a basis to generalise.
D2 is stated exactly in rev. 3. **D7 approved** (rev. 4): `kept_day` optional in the `POST` contract, never changed
after it is kept, deleted with its summary, never backfilled. Rev. 5 makes D1's window exact (60 dates, both edges
bounded).

| # | Question | Recommendation | Why |
|---|---|---|---|
| **D1** | The window | **60 calendar dates, today included** (rev. 5: exactly 60, §3.1) | The longest the data allows; 30 would rarely reach 5 + 5 |
| **D2** | The span condition | **A difference of at least 14 days** between the first and the last answered day (1 Nov → 15 Nov holds; → 14 Nov does not) | Not one number only: five days in one week say little |
| **D3** | What «not enough» shows | **One quiet line, no counts** (§9) | Says the feature exists without a target to reach. The alternative is to show nothing at all |
| **D4** | Where the switch lives | **Me, beside «your words return»** | One place for what Life may compute and show back |
| **D5** | The revisit point for a wider launch | **5 or more people with 10+ answered days in 30**, then a review | A floor to look again, never an automatic launch |
| **D7** | The day a summary was kept | **Store `kept_day`** from now on (one nullable column); summaries kept before it are unknown-day, and the days they could affect are left out and counted (§4.1) | The same rule the owner chose for B2 (D6 there): an event's day is the phone's day when it happened, stored. The alternative, no migration and the phone's current zone for every past summary, can move a summary by a day after a trip; the comparison would then have to say it is «by your current calendar», and still be wrong for that person |
| **D6** | How completeness is proven | **A new minimal read** with `complete` stated by the contract (§3.1) | It proves completeness from one snapshot, carries no text, and lets the server enforce DISCOVERIES. The alternative, adding `complete` to `GET /journey`, keeps every summary's text in a read C2 does not need it for. Either one is an API change, and needs this approval |
