# B2 · «Your words return» — design (rev. 2, 29 Nov 2026)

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

## 3. Backend change (tec-life-service, one small PR, no migration)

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
5. **Rev. 2 — the mark's date in the read (D2).** `GET /words/settings` returns each hidden mark with its
   `created_at`. The column already exists, so this is a read change only. The «still useful?» answers
   already carry `updated_at`.
6. **Rev. 2 — `POST /words/reset` (D4), a new endpoint, part of this approval.**
   - One transaction under the person lock (batch 1 §5). For the **chosen** kinds only, it deletes:
     - the hidden marks;
     - the «no longer useful» answers.
   - It does **not** touch:
     - the consent;
     - the chosen kinds;
     - a «still useful» answer;
     - anything of a kind that is not chosen.
   - It writes one audit row, `life.words.reset`, with the two counts: never an entry id, never a word.
   - It answers 409 if `WORDS_RETURN` is off, and is refused while a deletion is open (the guard, as for
     every batch-1 write).
   - **Why an endpoint and not a loop of the existing `DELETE` calls:** a loop that fails halfway leaves
     half the sentences reset, and the screen cannot say which half.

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
  - A mark's date comes from `created_at` (§3.5); an answer's date from `updated_at`, both converted to the
    local day.
- **The pick** = `pool[ hash(localDay + entry.id) mod pool.length ]`.
- **Shown** only if the pick is not hidden and not answered «no longer useful» (at any date).

**What this guarantees:**
| What happens during the day | Result |
|---|---|
| The person hides today's sentence, or answers «no longer useful» | It disappears; **no other sentence today**; tomorrow a new pick from the pool |
| The person answers the step again («not yet» / «done») | The pick does not change; only whether it shows (stuck or not) |
| The summary is deleted, JOURNEY is withdrawn, or WORDS_RETURN is withdrawn | Gone **at once** (the next read returns no entry / no grant); nothing waits for tomorrow |
| A new kept summary becomes the followed step | A different step, so its own pick. This is not a substitute for the same step |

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
| **D3** | «Still useful?» on the returned sentence | **Approved:** two answers; «no longer useful» stops it returning until a reset |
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

**Unit — reset (D4):**
- the count covers marks and «no longer useful» answers of the chosen kinds only;
- after a successful reset the count is 0;
- a failed reset leaves the count and says so.

**Backend:**
- §3.4;
- `GET /words/settings` returns each mark's `created_at`;
- `POST /words/reset` on real Postgres: only the chosen kinds; «still useful» answers, unchosen kinds,
  consent and choices untouched; one audit row with counts; 409 when off; refused while a deletion is open;
  waits on the person lock like the other batch-1 writes;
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

**The backend goes first.** The frontend reads `granted`, the marks' dates and the reset. Before §3 is
deployed, the switch would get 409 and say it could not be saved.

**Rollback:**
- **Frontend:** revert the PR; nothing stored to clean.
- **Backend:** the previous build (batch 1) reads every row B2 can write; the reset endpoint simply
  disappears. A rollback **past** batch 1 still needs `scripts/rollback-life-batch-1.sql` first.
