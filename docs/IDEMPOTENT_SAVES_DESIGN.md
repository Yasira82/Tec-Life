# Idempotent saves — a goal or a kept summary is created once, whatever the network does

> **Status:** Draft, rev. 3 (11 Dec 2026). Rev. 2 changed §2 steps 2–4, §2.1, §2.2, §5's first points and §7. Rev. 3
> corrects what §1 and §8 say about skills. Nothing here is built, merged, deployed or approved.
> **Source:** the gap that #160 and #161 left open, and recorded under "Not covered": if the connection drops after
> the server saved but before the answer arrives, the outcome is undetermined.
> **Repositories:** `tec-core-backend` (`tec-life-service`), then `Tec-Life`. Two PRs, two approvals.

## 1. The problem

Since #160 and #161, the page says "added" or "kept" only when the service's answer carries the created row
(`success === true` plus its id). That removed one bad case, a 2xx with no row. One case remains, and no client
check can close it:

1. The person taps **Add** (or **Keep**).
2. The service commits the row.
3. The answer is lost: the network drops, Pi Browser is backgrounded, or the gateway times out with a 504 after
   the service committed.
4. The page shows "not added". The person taps again, and **a second goal (or a second summary) is created.**

**Where it can happen** (`main` `1fe53d8`):

| Save | Client | Service | Duplicates today? |
|---|---|---|---|
| Goal from a coach proposal | `ProposalCard` → `acceptProposal` | `POST /identity/life/goals` → `createGoal` | **yes** |
| Goal from the Add form | `useLife.addGoal` (`GoalsView`; the old design's `Goals.tsx`) | the same | **yes** |
| Kept summary | `ProblemSession.keepIt` → `keepEntry` | `POST /identity/life/journey` → `addJourneyEntry` | **yes**. Each one also counts `j_kept` and takes one of the journey's limited places |
| Skill | `acceptProposal` | `POST /identity/life/skills` → `addSkill` | **no duplicate row**: a unique index on `(user_id, name_key)`. See below. Not idempotent in this design's sense |

**Skills, as the code is.** `addSkill` is **not** a Prisma `upsert`. Its own comment says "upsert", but the code
runs `findUnique` on `(user_id, name_key)`, then `update` if a row exists, or `create` if not. What prevents a
duplicate row is the schema's `@@unique([user_id, name_key])`, not the service's path. That has three
consequences:
- **A retry after a lost answer** finds the row and updates it (the newest spelling, a higher level, the note). It
  answers with the same row. There is no second row, but this is not a replay: it is an update, and it calls
  `recordIntent` again.
- **Two concurrent adds of one name** can both find nothing and both `create`. The second fails on the index
  (`P2002`), which is not caught there, so it is an error answer. There is still one row, but the page says it
  failed.
- **No idempotency key is involved.** Two different intents with the same name are, by design, the same skill.

So skills are **out of scope** here. No duplicate row is possible, and the guarantee comes from the database
constraint, not from a safe-retry contract. Catching that `P2002` in `addSkill` (answering with the existing row)
is a small, separate fix, noted in §8. This design covers goals and journey entries.

## 2. The design: a client key, unique in the database

**A request carries an `Idempotency-Key` header**, a UUID v4 the page makes **once per intent**: one proposal
card, one open Add form, one summary being kept. A retry of the same intent sends the same key.

**The service stores the key on the row it creates**, in a new nullable column `client_key UUID`. Each table gets
a unique index:

```sql
CREATE UNIQUE INDEX life_goals_user_client_key ON life_goals (user_id, client_key);
CREATE UNIQUE INDEX life_journey_entries_user_client_key ON life_journey_entries (user_id, client_key);
```

PostgreSQL allows any number of NULLs in a unique index, so rows without a key (every row today, and any request
without the header) are unaffected.

**On a create with a key:**
1. Insert the row with `client_key`, on whichever path creates it today (§2.1).
2. If the insert fails on **that** unique index, the same person already created this intent. The check is Prisma
   `P2002` whose `meta.target` names `user_id, client_key`. A `P2002` on any other constraint is rethrown, as
   today. The transaction that failed is aborted and is not used again.
3. **In a new query, outside that transaction**, the row is read with `WHERE user_id = <the verified owner> AND
   client_key = <the key>`. Both conditions are always present.
   - The owner is the one taken from the token for this request (`resolveUserId`), never from the body or the key.
   - A row of another person can never be returned, even if a key collided. The read has no path without
     `user_id`, and the index is per `(user_id, client_key)`, so another person's identical key is simply their
     own new row (§7).
   - If that read finds no row, the first save was deleted in between (a delete, JOURNEY off, or the purge). The
     answer is then the error the write path would give now: for the journey, 403 when the consent is off. It is
     **never** a success.
4. The service function returns a **distinct internal result**, `{ row, replayed: boolean }`. The controller uses
   `replayed` to skip its own side effects (§2.2). The public answer keeps the agreed envelope (D-I3):
   - same status (200 or 201);
   - same envelope, `{ success: true, data: { goal | entry }, replayed: true }`;
   - no second audit row;
   - no second `recordIntent`;
   - no second `j_kept` count.
5. A key that is not a UUID → **400**, before anything is written. Its shape is checked, and it is never logged.

### 2.1 The database index is the guarantee, on every path

`createGoal` does **not** always take the person lock. On `main` it has two paths:
- With `dualWriteOn()` and no measure, the create runs inside `personWrite`.
- Otherwise (a measured goal, or the switch closed) it runs `prisma.lifeGoal.create` **directly**, with no lock.

`addJourneyEntry` runs inside `consentWrite` → `personWrite`. Even there, `personWrite` takes the person key
**SHARED** (`life.service.ts`), so two writes of one person can run at the same time. The lock is not a guard
against a duplicate, and this design does not rely on it.

**The unique index is the only guarantee, and it holds on every path**, locked or not. In PostgreSQL, a second
insert of the same `(user_id, client_key)` waits for the first transaction to commit, then fails on the index.
Step 3's read then finds the first one's row. If the first transaction rolls back, the second insert succeeds
instead. Either way there is exactly one row.

### 2.2 Side effects are taken once, by the caller of the insert

| Side effect | Where it runs today | On a replay |
|---|---|---|
| `audit(... 'life.journey.added' ...)` | `addJourneyEntry`, after the write | **skipped**: the service returns before it |
| `recordIntent(userId, 'GOAL_CREATED')` | `createGoal`, after the create | **skipped**: the same |
| `countUnlessOperator(auth, 'j_kept')` | **the controller**, `POST journey`, after `addJourneyEntry` returns | **skipped**: the controller runs it only when `replayed === false` |

`j_kept` is counted in the controller, not the service. So the service must hand `replayed` back to it, as step 4
does. A test pins that a replay calls `countUnlessOperator` zero times.

**Why not Redis (the payment pattern).** Life's Redis is optional (`config/env.ts`, the intent window), so a key
there could be lost while the row stays. The column lives and dies with the row, in the same transaction. There is
nothing to expire and nothing to clean up.

**The journey's limit.** On a replay the entry already exists. The replay path is taken on the index conflict,
before any "journey is full" check can refuse the retry. The count check stays in the insert path. A replay never
reaches it, because the insert either succeeds or conflicts.

## 3. The page

| Caller | Where the key lives | A new key when |
|---|---|---|
| `ProposalCard` | the card's state (`useRef(crypto.randomUUID())`) | never. A card is one proposal |
| The Add form (`GoalsView` / `useLife.addGoal`) | the open form | the form is opened again, or after a confirmed add |
| `ProblemSession.keepIt` | the summary being kept | **the person edits the summary after a failure** (D-I1) |

**After a lost answer** the card and the keep button say the save **could not be confirmed**, and offer to try
again. Today they say "failed". The retry sends the same key: either the row is created now, or the first one is
returned. Either way there is one row, and the page then says "added" or "kept". There is no automatic retry; the
person's tap retries.

`acceptProposal(p, key)` and `keepEntry(draft, now, key)` take the key. The BFF routes forward one header,
`Idempotency-Key`, after checking its shape. `forwardLife` today sends only `Authorization` and `x-request-id`,
so it gets an explicit, single addition. The gateway's proxy passes request headers through. `proxy.service.ts` sets its own headers, and
`jwt-auth.ts` strips only the caller-supplied identity headers (`x-user-id`, `x-pi-uid`, `x-pi-username` and the
caller header). The backend PR checks this end to end.

## 4. Decisions for review

- **D-I1 — an edit after a failure is a new intent.** Suppose the first keep did save, the answer was lost, and the
  person then edits the summary and keeps again:
  - with the **old key**, the replay returns the *first* text, and the page shows what they replaced;
  - with a **new key**, both versions are kept.

  **Proposed: a new key on edit.** Two entries the person can see and delete beats one that silently is not what
  they wrote. With no edit, the key stays, and no duplicate is possible.
- **D-I2 — the key alone, or the key plus a hash of the content.** Some idempotency APIs refuse a reused key with a
  different body (409). Here the key is random and made by Life's own page, and a reused key is a page bug, not an
  attack: the owner is taken from the token, so another person cannot hit a key. **Proposed: the key alone.** A
  unit test in Tec-Life pins one key per intent and a new key per new intent.
- **D-I3 — the replay's status.** Proposed: the **same** status and envelope, plus `replayed: true`. A client that
  ignores `replayed` (every client today) sees a success, which is the truth.

**Review (rev. 2):** all three are **agreed by the reviewer**.
- **D-I2** is agreed on one condition: the key's life cycle is explicit (§3's table) and pinned by tests. That
  means one key per intent, the same key on retry, and a new key when the form reopens or the summary is edited.
- **D-I3** is agreed on one condition: the contract tests show that no side effect repeats (§2.2, §7).

## 5. Privacy and data rules

- **The key contains no text and no direct identifier.** It is random, made in the browser for one save.
- **It is still linked to a person's row,** so it is treated like the row itself. No claim is made that it is not
  personal data. It falls under the same access rules (read only with the verified owner's `user_id`), the same
  retention, and the same deletion as the row it sits on.
- **It is never sent to logs or audit rows.** That covers the BFF, the gateway's request log, the service's logger
  and `AuditLog`. A test checks that a malformed key's 400 does not echo it.
- **It is deleted with its row:**
  - a goal's delete;
  - a journey entry's delete;
  - turning JOURNEY consent off;
  - the right-to-delete purge.

  No new retention rule is needed, and no separate table outlives the data.
- **Consent is unchanged.** A journey write still runs under `consentWrite`. A replay only reads the person's own
  row by `(user_id, client_key)`, with the owner taken from the verified token. If JOURNEY was turned off after the
  first save, the row is gone and the retry is refused (403), as any keep would be.

## 6. Migration

`tec-life-service` applies its schema through `scripts/migrate.cjs` (core-backend CLAUDE.md). The change is
**additive**:
- two nullable columns;
- two unique indexes.

No backfill. It is written idempotently (`IF NOT EXISTS`), like the service's other migrations. Order: **the
migration and the service first**, then the page (an old page sends no header and behaves as today).

## 7. Tests

**tec-life-service, unit tests and real PostgreSQL:**
- The same key twice, one after the other → one row. The second answer has `replayed: true` and the same id.
- **Two concurrent requests with one key** (`Promise.all`, real PostgreSQL) → one row, both answers carry its id.
- No key → as today; two requests make two rows.
- A malformed key → 400, nothing written.
- The same key from **another person** → that person's own new row. The key is scoped by `user_id`.
- Journey: a replay when the journey is at its limit → 200 replay, not "full".
- Journey: a replay after JOURNEY was turned off → 403, no row.
- No second audit row and no second `recordIntent` on a replay. The **controller** test checks that
  `countUnlessOperator(…, 'j_kept')` is called **once** for two requests with one key.
- **Both goal paths**, the locked one (`dualWriteOn()`) and the direct `prisma.lifeGoal.create`: one row each, under
  concurrency.
- A `P2002` on another constraint is rethrown, not turned into a replay.
- **The replay read always filters by `user_id`.** A seeded row of person A with key K is never returned to person
  B sending K; B gets B's own new row.
- The first save deleted between the conflict and the read → the write path's error, never a success.
- The migration builds the schema (the CI check that compares migrations to the schema).

**Tec-Life:**
- One key per proposal card.
- The same key on retry.
- A new key when the form reopens.
- A new key after an edit (D-I1).
- The BFF forwards only a well-formed key.
- The page shows "could not be confirmed", and the retry then shows "added".
- e2e: the first answer is aborted after the fake service records the row, then a retry → **one** goal, shown once.

## 8. Not in this design

- **Skills:** out of scope (§1). The unique index prevents a duplicate row. A concurrent add can still answer with an
  error, which a separate small fix catches (a `P2002` on `(user_id, name_key)` → the existing row).
- **Updates and deletes:** a PATCH or a DELETE repeated gives the same end state.
- **Progress logging** (`addProgress`, π): repeating it **does** add twice. It is a financial-looking number and
  needs its own design under the goal-measurement spec, not a quiet extension of this one.
- **An automatic retry.**

## 9. Order

1. **tec-core-backend PR:** migration, service, BFF-visible contract, tests. After 21 Dec (the cost window);
   `tec-life-service` is not in the cost window's files, but the deploy order of that week is the owner's.
2. **Tec-Life PR:** the keys, the BFF header, the "could not be confirmed" state, tests.

Each merge and each deploy is the owner's decision. The runtime check (one goal after a forced lost answer) is
done after both deploys.
