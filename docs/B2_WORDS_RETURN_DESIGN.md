# B2 · «Your words return» — design (rev. 4, 30 Nov 2026)

**Status:** design only, for the owner's review. No code is written until it is approved.
**This file is the one reference for B2.** Later revisions edit this file; there is no second design document.

Plan: `tec-knowledge-base/audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md` §4 (B2) and §1
(the owner's decisions). The backend it builds on is tec-core-backend #551 (backend batch 1, merged and
deployed 29 Nov), whose design is `tec-life-service/docs/BACKEND_BATCH_1_DESIGN.md`.

**Revision 2** follows the owner's review of rev. 1:
- D1, D3, D4 and D5 are approved;
- D2 is approved in direction, on condition that no substitute sentence ever appears on the same day;
- D4 resets only the marks of the chosen kinds, and says so to the person.

The changes are in §3 (items 5–6), §4.2, §4.4, §5 and §6.

**Revision 3** follows the owner's review of rev. 2. Rev. 2's logic and D1–D5 are approved on condition of:
- the reset's guarantees, written out (§3.6 — the lock; the consent and the chosen kinds re-read inside the
  transaction; all or nothing);
- how a date becomes a local day (§4.2);
- tests at the local midnight and for a reset racing a change of kinds (§6).

The owner's approval of the endpoint's design is **not** an approval to build, merge or deploy it.

**Revision 4** follows the owner's review of rev. 3 and two decisions by the owner (30 Nov):
- **The day of a hide or a «no longer useful» is the person's local day WHEN IT HAPPENED** — recorded at that
  moment, never re-derived later from a timestamp in the phone's current zone. A trip or a change of the
  phone's zone never moves an old event to another day. **This needs a migration** (§3.7), so B2 is no
  longer «no migration».
- **«No longer useful» cannot be undone for one sentence.** The only way back is «show them all again»
  (§4.4), one of the allowed actions. The backend refuses every other path (§3.8).

The changes are in §3 (items 7–8), §4.2, §5, §6 and §7.

## 1. What B2 is

When the person is stuck on the step they are following, Life shows them **one sentence they wrote
themselves**, taken from the **same kept summary** that step came from:
- shown exactly as written;
- only from the kinds the person chose;
- nothing at all unless they turned the feature on.

Owner's rules (plan §1), which this design keeps word for word:
- off by default; turned on in **Me**; can be turned off at any time;
- only the **kinds** of sentence the person chose; **obstacles (`TRIGGERS`) off by default**;
- **never reworded**;
- from the **same conversation** the stuck step came from;
- nothing is shown from a stored copy once the conversation is deleted or the consent is withdrawn.

## 2. What exists already (backend batch 1, in production)

| Piece | Where |
|---|---|
| Consent `WORDS_RETURN`: exists but **refused** (`PUT /consent` true → 409), and not in `GET /consent` | `NOT_YET_GRANTABLE`, `SHOWN_CATEGORIES` |
| Chosen kinds, default none | `GET/PUT /words/settings` → `{ granted, kinds, hidden }` |
| «Don't show this one again» marks | `PUT /words/hidden`, `DELETE /words/hidden/:entryId/:kind` |
| «Still useful?» answers, with `updated_at` | `GET /memory/answers`, `PUT/DELETE /journey/:id/memory-answer…` |
| Withdrawal deletes the chosen kinds and the marks (ledgered, audited) | `setConsent` |
| No route returns a sentence: the sentence is read from the journey entry every time | by design |

The sentence itself lives only in the journey entry, in one of six fields: `helped`, `tried`, `triggers`,
`reason`, `practice`, `words`. B2 stores **no copy** of it anywhere, on the server or on the device.

## 3. Backend change (tec-life-service, one PR, one additive migration — rev. 4)

1. **Make `WORDS_RETURN` grantable:** remove it from `NOT_YET_GRANTABLE`. `DISCOVERIES` stays there (C2).
2. **Keep it out of `GET /consent`.** Found while reading the code for this design: **both** privacy screens
   draw a switch for every category the server returns, so leaving it in would put it on the wrong screen:
   - the current design (`SettingsView.tsx`, which everyone sees) would show a raw `WORDS_RETURN` switch;
   - the redesign (`MePrivacy.tsx`) would put it under «What TEC AI may read». That is false: TEC AI never
     reads it, because the context door excludes it.

   **The fix:**
   - `GET /consent` returns every category except `WORDS_RETURN` and `DISCOVERIES`. This list becomes a
     constant of its own, `OWN_SCREEN_CATEGORIES`, no longer derived from `NOT_YET_GRANTABLE`.
   - The switch's state is read from `GET /words/settings` (`granted`), which already returns it.
   - It is still **written** through `PUT /consent`: one writer, already audited, already ledgered on
     withdrawal.
3. **The start-up count and the rollback script.** `life.consent.ungated_rows` keeps counting **both**
   values, because a build older than batch 1 cannot read rows that hold them.
   - After B2 a non-zero count is expected, so the log line becomes an INFO count.
   - The rollback script stays a required step before any rollback **past batch 1**.
   - A rollback from B2 to batch 1 needs nothing: batch 1 reads these rows, and going back to refusing `true`
     does not touch rows already granted.
4. **Tests:**
   - `WORDS_RETURN` can be granted and withdrawn through `PUT /consent`;
   - `GET /consent` never lists it;
   - the context door never serves it;
   - the existing real-Postgres withdrawal test now starts from a real grant.
5. **Rev. 2 — the mark's date in the read (D2)** — *superseded in rev. 4 by item 7: the read returns each
   mark's and answer's `local_day`; `created_at` stays in the payload only as the fallback for rows that
   have no `local_day` (item 7).* `GET /words/settings` returns each hidden mark with its
   `created_at`. The column already exists, so this is a read change only. The «still useful?» answers
   already carry `updated_at`.
6. **Rev. 2 — `POST /words/reset` (D4), a new endpoint, part of this approval.** It takes **no body**: which
   kinds are reset is read from the database, never sent by the screen. It runs as **one `personWrite`**
   (batch 1 §5), and every guarantee below is inside that one transaction:

   | Guarantee | How |
   |---|---|
   | **Lock** | The first statement takes the person's advisory key **shared**, the same lock as every batch-1 write. A deletion of this person (exclusive) and the reset never overlap. A change of kinds also takes it shared, so the advisory key alone does not order the two — the **Kinds** row does |
   | **Deletion in progress** | After the lock, the deletion guard is asked again (`assertServing`, Layer 2). Open or held → 503 and nothing written |
   | **Consent** | `WORDS_RETURN` is re-read **inside** the transaction, after the lock. Not granted → 409 and nothing written |
   | **Kinds** | The chosen kinds are read from `life_words_settings` **inside** the transaction, after the lock and the consent check, with `SELECT … FOR UPDATE` on the person's settings row. The value the screen held is never used. A change of kinds writes that same row, so the two are serialized on it (below) |
   | **Deletes** | `life_words_hidden` WHERE `user_id` = the person AND `kind` IN the kinds just read · `life_memory_answers` WHERE `user_id` = the person AND `kind` IN the kinds just read AND `answer` = `NO_LONGER_USEFUL`. No chosen kinds → nothing deleted, still audited with zero counts |
   | **Untouched** | `STILL_USEFUL` answers, every row of an unchosen kind, the consent, the chosen kinds |
   | **Audit** | One `life.words.reset` row **in the same transaction**: `{ hidden: n, no_longer_useful: m }`, never an entry id, a kind's sentence or a word |
   | **Failure** | Any statement failing (a delete or the audit row) throws and the whole transaction **rolls back**: nothing deleted, nothing audited, and the screen is told it failed |

   **The kinds race, pinned — serialized on the settings row.** `PUT /words/settings` updates the person's
   settings row, which takes that row's lock until its transaction ends; the reset reads the row `FOR UPDATE`.
   - A change **in flight** when the reset reads → the reset **waits** for it to commit, then reads (READ
     COMMITTED) and uses the **new** kinds.
   - A reset that read first → the change waits until the reset has committed; the reset used the kinds the
     person had when they pressed it, which is what the confirmation told them.
   - No settings row yet → no chosen kinds → nothing to reset (zero counts, audited).

   Either way the reset uses exactly one committed set of kinds, the latest at the moment it reads them —
   never a value from the screen, never a mixture.

   **Why an endpoint and not a loop of the existing `DELETE` calls:** a loop that fails halfway leaves half the
   sentences reset, and the screen cannot say which half.
7. **Rev. 4 — the local day of the event, recorded when it happens (owner, 30 Nov).**
   - **Migration** `<timestamp>_life_b2_local_day`, additive only, in one `BEGIN … COMMIT` like batch 1's:
     a nullable `local_day DATE` on `life_words_hidden` and on `life_memory_answers`. No index, no default,
     no backfill, no change to an existing column.
   - **What is stored is the day, not the zone.** The phone sends `local_day` (`YYYY-MM-DD`, its
     `localDayKey()` at the moment of the tap) with `PUT /words/hidden` and with `PUT …/memory-answer`. A
     day says exactly what the rule needs; a time zone would say more about where the person is than Life
     needs to know, so it is not kept.
   - **Validated like the step answers:** the same `parseStepDay` (within one day of the server's UTC date,
     else 400). Required on both writes from B2's build on; a missing or malformed day → 400, nothing
     written.
   - **Written with the event, in the same statement:** a new mark → its day; an answer created or
     **changed** → the day of that change (the answer and its day move together).
   - **Read:** `GET /words/settings` returns `{ entry_id, kind, local_day }` per mark, and
     `GET /memory/answers` adds `local_day` to each answer.
   - **Older rows (policy for events before B2).** A row written before B2 has `local_day` NULL. For those
     only, the phone falls back to its current zone on `created_at` / `updated_at` (rev. 3's rule). How many
     exist: zero hidden marks can exist (hiding needs `WORDS_RETURN`, which batch 1 refuses), and answers
     have no screen yet. The read-only pre-deploy query (§7) counts both; a non-zero count is reported
     before the deploy, never silently accepted.
   - **Rollback:** the batch-1 build ignores the new columns (Prisma reads only the columns it knows); they
     stay, harmless. The batch-1 rollback script is unchanged.
8. **Rev. 4 — «no longer useful» is undone only by the reset (owner, 30 Nov).** In the backend, so that no
   screen or direct call can break D2's stability:
   - `PUT …/memory-answer` that would change a `NO_LONGER_USEFUL` answer to `STILL_USEFUL` → **409**
     («use "show them all again"»), nothing written;
   - `DELETE …/memory-answer/:kind` on a `NO_LONGER_USEFUL` answer → **409**, same reason. Deleting a
     `STILL_USEFUL` answer stays allowed;
   - `POST /words/reset` (item 6) is the one path that removes a `NO_LONGER_USEFUL` answer, besides the
     deletions that remove everything (entry deleted, JOURNEY withdrawn, purge, erasure);
   - `STILL_USEFUL` → `NO_LONGER_USEFUL` stays allowed (that is the answer on Today);
   - these checks run **inside** the answer's `personWrite`, on the row as it is after the lock, never on
     what the screen last saw.

   This narrows two batch-1 routes. No screen calls them today (the answers have no screen yet), so no
   behaviour anyone has seen changes.

## 4. Frontend (Tec-Life, redesign only — the owner's account until the transition review)

### 4.1 Me › «Your words return»

A section of its own in Me, **not** inside «What TEC AI may read». It holds:
- **The switch.** It reads `GET /words/settings`.granted and writes `PUT /consent { WORDS_RETURN }`.
- **Turning it on** opens the six kinds as checkboxes, **none checked** (D5). Obstacles are never checked
  unless the person checks them. The section says nothing will return until a kind is chosen. Choices are
  saved with `PUT /words/settings`.
- **Turning it off** says what it removes (the chosen kinds and the hidden marks — never a summary, never a
  sentence) and asks once, like the keep switches.
- **«Hidden sentences: n — show them all again»** (D4, §4.4).

### 4.2 Today › one sentence under the step

**The day.** Every day here is the person's **local calendar day** (`localDayKey`, the phone's date, the same
key the step answers are stored under), never UTC.

**The day of an event is the day it happened (rev. 4, owner).** A hide and a «no longer useful» carry the
`local_day` the phone sent **when the person tapped** (§3.7). The pool compares that stored day with today's
`localDayKey()` — a plain string comparison of two calendar days. Nothing re-derives an event's day from a
timestamp in the phone's current zone, so changing the phone's zone or travelling later never moves an old
event to another day. Only a row written before B2 (no `local_day`) falls back to the phone's current zone on
its timestamp (§3.7). «Today» itself is always the phone's current day.

**Stuck (D1).** The step being followed (`followedStep`, the one Today shows) is stuck when its **latest**
answer is «not yet» and that answer's day is **today or yesterday**. A «done» or «partly» given after it means
the step is not stuck.

**Shown only when all of these hold** (re-checked on every load and on every new answer):
1. `WORDS_RETURN` is granted and the journey is kept;
2. the followed step is stuck;
3. today's pick (below) exists, and it is not hidden or answered «no longer useful».

**Today's pick (D2) — one sentence per day, and never a substitute on the same day.** No record of what was
shown is kept anywhere. The pick is computed from records whose dates make it stable through the day:
- **The pool:** the chosen kinds, in a fixed canonical order, whose field in the followed entry is non-empty
  **and** that were not hidden or answered «no longer useful» **before today**.
  - A mark or answer made **today** keeps its kind in the pool. That is what stops a substitute from
    appearing: the pick stays on the hidden sentence, and so nothing is shown.
  - A mark's day is its stored `local_day`; an answer's day is the `local_day` stored with its latest change
    (§3.7). Because a «no longer useful» can never become «still useful» again except by the reset (§3.8), a
    «no longer useful» answer's day is always the day it became «no longer useful».
- **The pick** = `pool[ hash(localDay + entry.id) mod pool.length ]`.
- **Shown** only if the pick is not hidden and not answered «no longer useful» (at any date).

**What this guarantees:**
| What happens during the day | Result |
|---|---|
| The person hides today's sentence, or answers «no longer useful» | It disappears; **no other sentence today**; tomorrow a new pick from the pool |
| The person answers the step again («not yet» / «done») | The pick does not change; only whether it shows (stuck or not) |
| The summary is deleted, JOURNEY is withdrawn, or WORDS_RETURN is withdrawn | Gone **at once** (the next read returns no entry / no grant); nothing waits for tomorrow |
| A new kept summary becomes the followed step | A different step, so its own pick. This is not a substitute for the same step |
| The person changes the phone's time zone, or travels | Old hides and answers keep the day they happened (§3.7); the pool does not change. Only «today» follows the phone, as for the step answers |
| Any attempt to turn a «no longer useful» back into «still useful», or to delete it, outside the reset | Refused by the backend (§3.8); the pick does not change |

**What can still change the pick on the same day** — only explicit actions in Me or on the person's own
words, never anything on Today:
- choosing different kinds;
- «show them all again» (§4.4);
- editing that summary's words. Editing a field also clears its old marks and answers (batch 1).

The section tells the person that a change there takes effect immediately.

**How it is shown:**
- one sentence, verbatim (`<bdi>`, `translate="no"`, nothing trimmed or reworded);
- labelled with its kind and «from your summary of <date>»;
- two answers, «still useful» / «no longer useful» (D3, `PUT /journey/:id/memory-answer`), and «Don't show
  this again» (`PUT /words/hidden`).

**Unknown is no.** A failed or unfinished read of the journey, the settings or the answers shows nothing.
The screen never guesses whether a sentence is hidden.

### 4.3 What is never done
- no copy of a sentence in storage, a cookie, the URL or the service worker; no record of what was shown;
- no rewording, translation, summary or AI call on the sentence;
- no sentence from another entry, even of the same goal (the plan: a semantic match would need AI, and is
  refused).

### 4.4 «Show them all again» (D4)
- **Before it runs, a confirmation:** «The hidden sentences, and the ones you marked "no longer useful", of
  the kinds you chose can come back on Today. Your choices and your consent stay as they are.»
- It calls `POST /words/reset` (§3.6). On success the count goes to 0. On failure the count stays and the
  screen says so; nothing is half-reset.
- Kinds that are not chosen keep their marks. If the person chooses that kind later, its hidden sentences
  stay hidden.

## 5. Decisions

| # | Question | Decision |
|---|---|---|
| **D1** | When is the step «stuck»? | **Approved (owner, 29 Nov):** the latest answer is «not yet», today or yesterday, by the person's **local** date |
| **D2** | «At most once a day» | **Approved in direction; rev. 2 adds the rule:** one pick per day from a pool fixed by dates; a sentence hidden or answered «no longer useful» on Today leaves **no substitute that day**; deletion or withdrawal hides it at once (§4.2) |
| **D3** | «Still useful?» on the returned sentence | **Approved:** two answers; «no longer useful» stops it returning until a reset. **Rev. 4 (owner, 30 Nov):** it cannot be undone for one sentence; only the reset undoes it, enforced in the backend (§3.8) |
| **D6** | The day of an event after a change of time zone | **Owner, 30 Nov:** the local day **when it happened**, stored with the event (§3.7, migration); a later change of the phone's zone never re-classifies it. The day, not the zone, is stored |
| **D4** | Managing hidden sentences | **Approved; rev. 2 adds the rule:** a count with «show them all again», no list of sentences. It resets the hidden marks and the «no longer useful» answers **of the chosen kinds only**, never the consent or the choices, and says those sentences may appear again (§4.4, §3.6) |
| **D5** | Kinds checked on first turning on | **Approved:** none. The person chooses; obstacles stay off unless chosen |

## 6. Tests and acceptance

**Unit** (pure `src/lib/life/words-return.ts`):
- nothing shown without opt-in;
- only chosen kinds; obstacles never unless chosen;
- only from the followed step's own entry;
- hidden and «no longer useful» excluded;
- a deleted entry or a withdrawal → nothing;
- verbatim: the exact string, including spaces and both scripts;
- every unknown → nothing.

**Unit — stuck (D1):**
- «not yet» today → stuck; «not yet» yesterday → stuck; «not yet» two days ago → not stuck;
- «not yet» yesterday then «done» today → not stuck;
- the day is the local key: a test runs with a time zone where the local date differs from the UTC date and
  checks that the local one is used.

**Unit — the day's pick (D2):**
- the same pick all day for the same records;
- a different day → a pick drawn again (over many days every kind in the pool is picked);
- the pick hidden today → nothing shown, and the other sentences of the pool are **not** shown that day;
- the pick answered «no longer useful» today → the same;
- a sentence hidden **yesterday** is out of today's pool;
- a new step answer during the day does not change the pick;
- a deleted entry or a withdrawn consent → nothing, on the same day.

**Unit — the local midnight (owner, rev. 2 review)** — run with a fixed device time zone that is **not**
UTC (e.g. UTC+3):
- a sentence hidden at **23:58 local** on day N (still day N in UTC) → it keeps its place in day N's pool;
  on day N+1 it is **out** of the pool;
- a sentence hidden at **00:30 local** on day N+1, when UTC is still day N → it is treated as hidden **on
  day N+1** (today): it stays in day N+1's pool, nothing replaces it that day, and it is out on day N+2;
- the same two cases for a «no longer useful» answer;
- (rev. 4: these days are the stored `local_day`, as the phone sent them at the tap.)

**Unit — a change of time zone (D6, rev. 4):**
- a sentence hidden at 23:58 local on day N in UTC+3 (`local_day` = N) → the phone moves to UTC−5, where
  the current instant is still day N−1 or already N: the mark's day stays **N**; it is in day N's pool and
  out of N+1's;
- a sentence hidden at 00:30 local on day N+1 in UTC+3 → the phone moves west: its day stays **N+1**;
- the pick computed before and after the zone change, for the same «today», is the same sentence;
- a row with no `local_day` (written before B2) uses the phone's current zone on its timestamp — the one case
  where a zone change can move a day, tested so that it stays limited to such rows.

**Unit — «no longer useful» stays (D3, rev. 4):**
- the Today card offers no way to turn a «no longer useful» back; after «no longer useful» on Today, the
  same day shows nothing and no other sentence;
- over the following days that sentence never returns, until a reset; after the reset it is in the pool again
  (and may be picked the same day — the reset is an allowed action).

**Unit — reset (D4):**
- the count covers marks and «no longer useful» answers of the chosen kinds only;
- after a successful reset the count is 0;
- a failed reset leaves the count and says so.

**Backend:**
- §3.4;
- the migration: additive only, the migrations still build exactly the schema (`check-migrations-match-schema`),
  applied on a copy of the current schema with existing rows (their `local_day` stays NULL), one transaction;
- `PUT /words/hidden` and `PUT …/memory-answer` store the `local_day` sent; missing, malformed or more than
  a day from the server's date → 400 and nothing written; a changed answer moves its `local_day` with it;
- `GET /words/settings` and `GET /memory/answers` return `local_day`;
- **§3.8 on real Postgres:** `NO_LONGER_USEFUL` → `STILL_USEFUL` → 409 and the row unchanged (answer and day);
  `DELETE` of a `NO_LONGER_USEFUL` answer → 409 and the row kept; `DELETE` of a `STILL_USEFUL` one → allowed;
  `STILL_USEFUL` → `NO_LONGER_USEFUL` → allowed, with the new day; the reset still removes `NO_LONGER_USEFUL`;
  the check sees the row after the lock (a race with a reset: the reset first → the row is gone → the PUT
  creates a fresh answer; the PUT first → the reset removes the result if it is «no longer useful»);
- `POST /words/reset` on real Postgres:
  - only the chosen kinds; «still useful» answers, unchosen kinds, consent and choices untouched;
  - one audit row with the counts, in the same transaction;
  - a body sent with it is ignored (the kinds come from the database);
  - 409 when `WORDS_RETURN` is off; 503 while a deletion is open or held;
  - the lock seen in `pg_locks`; a deletion of the person waits for it, and it waits for that deletion;
  - **the audit row made to fail → nothing deleted** (full rollback);
  - **kinds changed at the same time** (paused at the seam, as in batch 1's race tests):
    - a change paused **before its commit** while the reset reads → the reset is seen **waiting** in
      `pg_locks`; after the change commits, the reset resets the **new** kinds;
    - the reset paused after its `FOR UPDATE` read → the change is seen waiting; the reset resets the **old**
      kinds; the change then commits;
    - in both, the rows of the other set are untouched;
    - control: with `FOR UPDATE` removed, the first case resets the old kinds — the test must fail then;
- the batch-1 deletion paths re-run.

**E2E** (redesign suite, its variables set in **both** processes):
- turn on;
- choose a kind;
- answer «not yet» and see the sentence;
- hide it, and see that no other sentence appears;
- «show them all again», and see it return;
- turn off.

**Copy and layout:** the new copy in 12 languages; RTL and LTR.

**After deploy:** checked on the owner's phone before anything else is built.

## 7. Order, approvals, rollback

1. This design → owner's review → approval.
2. Backend PR (§3, including the new endpoint) → owner's merge. A merge to `main` deploys tec-life-service,
   so the merge is also the deploy → checked.
3. Frontend PR (§4) → owner's merge → Vercel → checked on the phone.

**The backend goes first.** The frontend reads `granted`, the stored days and the reset, and sends
`local_day`. Before §3 is deployed, the switch would get 409 and say it could not be saved.

**Before the backend deploy (rev. 4 — there is a migration again):** a read-only query in tec-life-service's
console, like batch 1's: the two new columns do not exist yet, the migration is not recorded, no failed
migration is pending, and the count of existing hidden marks and memory answers (the rows that will keep
`local_day` NULL — expected 0 and near 0).

**Rollback:**
- **Frontend:** revert the PR; nothing stored to clean.
- **Backend:** the previous build (batch 1) reads every row B2 can write and ignores the two new columns,
  which stay; the reset endpoint disappears, and so does §3.8's refusal (batch 1 allowed undoing «no longer
  useful»). A rollback **past** batch 1 still needs `scripts/rollback-life-batch-1.sql` first.
