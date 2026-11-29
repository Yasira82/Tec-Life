# B2 · «Your words return» — design (rev. 1, 29 Nov 2026)

**Status:** design only, for the owner's review. No code is written until it is approved.
**This file is the one reference for B2.** Later revisions edit this file; there is no second design document.

Plan: `tec-knowledge-base/audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md` §4 (B2) and §1
(the owner's decisions). The backend it builds on is tec-core-backend #551 (backend batch 1, merged and
deployed 29 Nov), whose design is `tec-life-service/docs/BACKEND_BATCH_1_DESIGN.md`.

## 1. What B2 is

When the person is stuck on the step they are following, Life shows them **one sentence they wrote
themselves**, from the **same kept summary** that step came from. The sentence is shown exactly as written,
only for the kinds they chose. Nothing is shown unless they turned it on.

Owner's rules (plan §1), which this design keeps word for word:
- off by default; turned on in **Me**; can be turned off at any time;
- only the **kinds** of sentence the person chose; **obstacles (`TRIGGERS`) off by default**;
- **never reworded**;
- from the **same conversation** the stuck step came from;
- nothing is shown from a stored copy once the conversation is deleted or the consent is withdrawn.

## 2. What exists already (backend batch 1, in production)

| Piece | Where |
|---|---|
| Consent `WORDS_RETURN` — exists, **refused** (`PUT /consent` true → 409), not in `GET /consent` | `NOT_YET_GRANTABLE`, `SHOWN_CATEGORIES` |
| Chosen kinds, default none | `GET/PUT /words/settings` → `{ granted, kinds, hidden }` |
| «Don't show this one again» marks | `PUT /words/hidden`, `DELETE /words/hidden/:entryId/:kind` |
| «Still useful?» answers | `GET /memory/answers`, `PUT/DELETE /journey/:id/memory-answer…` |
| Withdrawal deletes the kinds and the marks (ledgered, audited) | `setConsent` |
| No route returns a sentence — the sentence is read from the journey entry every time | by design |

The sentence itself lives only in the journey entry (`helped`, `tried`, `triggers`, `reason`, `practice`,
`words`). B2 stores **no copy** of it anywhere — not on the server, not on the device.

## 3. Backend change (tec-life-service, one small PR)

1. **Make `WORDS_RETURN` grantable:** remove it from `NOT_YET_GRANTABLE`. `DISCOVERIES` stays there (C2).
2. **Keep it out of `GET /consent`.** Found while reading the code for this design: **both** privacy screens
   draw a switch for every category the server returns —
   - the current design (`SettingsView.tsx`, everyone) would show a raw `WORDS_RETURN` switch;
   - the redesign (`MePrivacy.tsx`) would put it under «What TEC AI may read», which is false: TEC AI never
     reads it (the context door excludes it).

   So the list `GET /consent` returns becomes «every category but `WORDS_RETURN` and `DISCOVERIES`»
   (a new constant, `OWN_SCREEN_CATEGORIES`, instead of deriving it from `NOT_YET_GRANTABLE`). Its state is
   read from `GET /words/settings` (`granted`), which already returns it. It is still **written** through
   `PUT /consent` — one writer, already audited, already ledgered on withdrawal.
3. **The start-up count and the rollback script:** `life.consent.ungated_rows` keeps counting **both**
   values (rows a build older than batch 1 cannot read). After B2 a non-zero count is expected, so the log
   line becomes an INFO count, and the rollback script stays a required step before any rollback **past
   batch 1**. A rollback from B2 to batch 1 needs nothing: batch 1 reads these rows, and refusing `true`
   again does not touch rows already granted.
4. Tests: grant/withdraw `WORDS_RETURN` through `PUT /consent`; `GET /consent` never lists it; the context
   door never serves it; the existing real-Postgres withdrawal test now runs from a real grant.

No migration. No new endpoint.

## 4. Frontend (Tec-Life, redesign only — the owner's account until the transition review)

### 4.1 Me › «Your words return»
A section of its own in Me, **not** inside «What TEC AI may read»:
- the switch (reads `GET /words/settings`.granted, writes `PUT /consent { WORDS_RETURN }`);
- when on: the six kinds as checkboxes, saved with `PUT /words/settings`; obstacles unchecked unless the
  person checks them;
- turning it off says what it removes (the chosen kinds and the hidden marks — never a summary, never a
  sentence) and asks once, like the keep switches;
- «Hidden sentences: n — show them again» (see D4).

### 4.2 Today › one sentence under the step
Shown only when **all** of these hold, re-checked on every load and every new answer:
1. `WORDS_RETURN` granted and the journey kept;
2. the step being followed (`followedStep`, the same one Today shows) is **stuck** (D1);
3. that **same entry** has a non-empty field of a chosen kind;
4. that (entry, kind) is not hidden and not answered «no longer useful» (D3).

Then: one sentence, shown verbatim (`<bdi>`, `translate="no"`, no trimming beyond the field), labelled with
its kind and «from your summary of <date>», with two actions: «Don't show this again» (`PUT /words/hidden`)
and, if D3 is approved, «Still useful?». **At most once a day:** the sentence is chosen deterministically
from the day key among the candidates, so the same one stays all day and nothing is stored (D2).

### 4.3 What is never done
- no copy of a sentence in storage, a cookie, the URL or the service worker;
- no rewording, translation, summary or AI call on the sentence;
- no sentence from another entry, even of the same goal (the plan: a semantic match would need AI — refused);
- no sentence while any of the four conditions above is unknown (a failed read hides it; it never guesses).

## 5. Decisions for the owner

| # | Question | Recommendation | Why |
|---|---|---|---|
| **D1** | When is the step «stuck»? | **The last answer to the step is «not yet»** (today or yesterday) | Earliest useful moment; C1's «3 days in a row» would wait three days before returning a sentence that might help on day one. Alternative: reuse C1's rule exactly |
| **D2** | «At most once a day» | **One sentence per day, the same all day**, picked from the day key; no record of what was shown | Needs no storage. A «shown today» record would be a new stored fact about the person |
| **D3** | «Still useful?» on the returned sentence | **Yes, in B2**: two buttons under the sentence; «no longer useful» stops it returning, and is undone with the hidden ones (D4) | The backend exists; it is the natural place to ask. Alternative: leave the buttons to a B1 follow-up |
| **D4** | Managing hidden sentences | **A count in Me with «show them all again»** (one action, no list of sentences): it removes the hidden marks and the «no longer useful» answers of the chosen kinds | A list would show the hidden sentences again, which is what hiding asked not to do |
| **D5** | Kinds pre-checked when the person first turns it on | **None pre-checked**; the switch opens the six choices and says nothing returns until one is chosen | The owner's «only the kinds they chose» read strictly. Alternative: all but obstacles pre-checked |

## 6. Tests and acceptance (from the plan, plus what this design adds)

Unit (pure `src/lib/life/words-return.ts`): nothing without opt-in · only chosen kinds · obstacles never
unless chosen · only from the followed step's own entry · hidden and «no longer useful» excluded · a deleted
entry or a withdrawal → nothing · verbatim (the exact string, including spaces and both scripts) · the same
sentence all day and a different pick only on another day · every unknown → nothing.
Backend: §3.4, plus the deletion paths on real Postgres (already covered by batch 1, re-run).
E2E (redesign suite with its variables set in **both** processes): turn on, choose a kind, answer «not yet»,
see the sentence, hide it, turn off. 12 languages for the new copy; RTL and LTR.
After deploy: checked on the owner's phone before anything else is built.

## 7. Order, approvals, rollback

1. This design → owner's review → approval.
2. Backend PR (§3) → owner's merge = deploy (a merge to `main` deploys tec-life-service) → checked.
3. Frontend PR (§4) → owner's merge → Vercel → checked on the phone.

The backend goes first: the frontend reads `granted` and writes the consent; before §3 is deployed the switch
would get 409 and say it could not be saved.

**Rollback:** frontend — revert the PR, nothing stored to clean. Backend — the previous build (batch 1) reads
every row B2 can write; a rollback **past** batch 1 still needs `scripts/rollback-life-batch-1.sql` first.
