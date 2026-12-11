# Idempotent saves — a goal or a kept summary is created once, whatever the network does

> **Status:** Draft, 11 Dec 2026. Nothing here is built, merged, deployed or approved.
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
| Skill | `acceptProposal` | `POST /identity/life/skills` → `addSkill` | **no**. Already idempotent: an `upsert` on `(user_id, name_key)` |

Skills need no change. This design covers goals and journey entries.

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
1. Insert the row with `client_key`, exactly as today.
2. If the insert fails on that unique index (Prisma `P2002` on `client_key`), the same person already created
   this intent. The transaction is aborted. **Outside it**, the row is read by `(user_id, client_key)` and
   returned with `replayed: true`:
   - same status (200 or 201);
   - same envelope, `{ success: true, data: { goal | entry }, replayed: true }`;
   - no second audit row;
   - no second `recordIntent`;
   - no second `j_kept` count.
3. A key that is not a UUID → **400**, before anything is written. Its shape is checked, and it is never logged.

**Why the index and not a check under the person lock.** `personWrite` takes the person key **SHARED**
(`life.service.ts`), so two writes of one person run at the same time. A "look first, then insert" under that
lock lets two concurrent retries both insert. The unique index is the only guard that holds under concurrency.
In PostgreSQL the second insert waits for the first to commit, then fails on the index, and the read returns
the first one's row.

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

## 5. Privacy and data rules

- **The key is random and carries no content.** It is not personal data, it is never logged, and it is never in an
  audit row.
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
- No second audit row, `recordIntent` or `j_kept` on a replay.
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

- **Skills:** already idempotent.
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
