# The redesign for everyone, «Lens», Activity removed — design (rev. 4, 4 Dec 2026) — **Draft**

**Status: Draft, for review.** Nothing here is approved. Code, merge, deploy and switching the redesign on for
everyone each need their own approval.

**Rev. 3 records the owner's decisions:**
- **3 Dec:** the redesign reaches **everyone at once**, not in stages.
- **4 Dec:** **Activity is dropped** from Life — not moved into the section.
- **4 Dec:** «My mirror» is renamed **«عدسة» / «Lens»**, not «Insights». The names were compared against the section's six tasks (§4).
  The section's function is unchanged; turning it into a complete record is a separate subject.
- **4 Dec:** **no Edge Config.** The switch stays on env vars, and the rollback is Vercel's instant rollback (§2).

Rev. 1 proposed staged percentages and moving Activity, and rev. 2 used «Insights»; all three are withdrawn.

**Why.** The four-tab redesign (`NewApp`) is on `main` and in production, but it is switched on for **the owner only**
(`src/lib/server/design-flag.ts`; KB C-02 row 37). Everyone else still sees the current design (`app/app/page.tsx`).
The work done since 28 Nov — Today, My goals, My mirror, Me, B1, B2, C1, C2, A1, A2 and Tec-Life #154 — has been seen
by one person.

The production readings on 3 Dec say «real use: not yet met», and fewer than 5 people came back after a week
(KB `session-69.md` §37). Opening the redesign comes before any new feature (the «magic button» included).

**Readiness review (read-only, `main` at `dd9570d`, 3 Dec).** These are the owner's conditions for removing the old
design. This document opens the new one; it does **not** remove the old one.

| Condition | State |
|---|---|
| Budget + cash flow moved | ✅ Budget in Me (A1), cash flow in My mirror › Month (A2), both Runtime Verified |
| 12 languages | ✅ Every copy module the four tabs use has the 12 languages. The admin readings have ar + en only (admin-only) |
| RTL / LTR | ✅ e2e: «Arabic: right to left», «English: left to right», at Pi Browser width |
| Android / Pi Browser | ✅ The owner's phone, repeatedly |
| iOS | ⚠️ Not tested. #154 showed that an older WebKit can break a whole module → one check before the switch (§5) |
| Parity with the old design | ✅ by decision: **Activity** is the only old-design screen with no place in the redesign, and the owner dropped it (§3) |

## 1. Scope

| # | Change | Layer |
|---|---|---|
| R1 | `design-flag.ts`: an **everyone** mode next to the name list | server (the `/app` layout) |
| R2 | «My mirror» is renamed **«عدسة» / «Lens»** (the owner's choice, 4 Dec) | copy, 12 languages |
| R3 | **Activity** is not carried into the redesign (the owner's decision, 4 Dec) | none in code — §3 |

No backend change, no API change and no new route. The old design is untouched and stays the fallback.

## 2. R1 — everyone

**Today:** `{ enabled, users }`. The redesign is shown only to a verified `pi_username` on the list; any doubt gives
the old design (P6). Without `EDGE_CONFIG` the config comes from the env vars `LIFE_REDESIGN_ENABLED` /
`LIFE_REDESIGN_USERS`.

**Where the config lives — checked 4 Dec.**
- The owner's screenshots of Vercel → `tec-life` → Settings → Environment Variables show `LIFE_REDESIGN_ENABLED`
  (`true`) and `LIFE_REDESIGN_USERS` (the owner), on Production, both of type Config.
- A search for «EDGE» finds nothing: **`EDGE_CONFIG` is not set.** The switch therefore reads the env vars.
- **Owner's decision (4 Dec):** no Edge Config is added. `everyone` is the env var `LIFE_REDESIGN_EVERYONE`.

The code still reads Edge Config when `EDGE_CONFIG` is set, so both shapes stay supported:

**Proposed config** (env `LIFE_REDESIGN_EVERYONE`, or the Edge Config item `life_redesign` if one is ever added):

```json
{ "enabled": true, "users": ["name"], "everyone": true }
```

**Decision order:**
1. Every rule that exists today runs first, unchanged: no config, the switch off, no token, a bad token or no secret
   gives the old design.
2. Then a name on `users`, or `everyone: true`, gets the redesign.
3. Otherwise the person gets the old design.

**Rules:**
- **A verified token is still required.** `everyone` means every *signed-in* person, never an anonymous visitor.
- **Parsing is strict.** `everyone` must be a boolean. Any other value makes the whole config invalid, which gives
  everyone the old design. An absent field means `false`, so today's config keeps working unchanged.
- **Reason** (logged, never shown, never a name): add `everyone`.
- **Turning it on (env):** set `LIFE_REDESIGN_EVERYONE=true` on Production, then **Redeploy**. A Vercel function
  reads its env as it was when it was deployed, so a change does nothing until a new deployment.
- **Rollback (env) — Vercel's Instant Rollback** to the last production deployment from before the switch:
  - it needs no build;
  - that deployment carries the env from before, so everyone is back on the old design at once;
  - **its cost:** it also brings back that deployment's code.
- **The condition that keeps the rollback clean:** **nothing else is merged to Tec-Life's `main` in the days after the
  switch.** Then the deployment from before the switch differs only in the switch, and rolling back undoes the switch
  alone.
- **A slower, code-neutral rollback:** remove `LIFE_REDESIGN_EVERYONE` (or set it to `false`) and redeploy.
- With Edge Config (not set today), the rollback would be `everyone: false`, effective on the next page load.

**Tests:**
- the parse table: `true`, `false`, absent, a string, a number;
- `everyone` with each existing doubt case, each still giving the old design;
- `everyone: false` behaving exactly as today.

## 3. R3 — Activity dropped

The old design's Activity tab lists the person's own recent TEC events from Analytics (`GET /api/bff/life/activity`,
own-scope): payments, orders, joining, identity, Epic, Zone and Connection milestones, and sales.

**The owner's decision (4 Dec):** these events are not Life's.
- They are the person's history in TEC, and their natural place is the Hub or Analytics.
- Payments already appear in Life's budget and in the cash flow.
- The redesign therefore has **no Activity section**.

**What this changes, and what it does not:**
- **Nothing in code in this design.** The old design keeps its Activity tab, for those who see it, until the old
  design is removed (its own later design).
- The BFF route `/api/bff/life/activity`, `useActivity` and `Activity.tsx` stay as they are. Removing them belongs to
  the removal of the old design.
- **Tec-Life `CLAUDE.md`** lists «FEATURE slice 2 — Activity timeline» as built. The implementation PR adds one line
  to it: the slice is in the old design only, and dropped from the redesign by the owner's decision.
- Removing the slice is **not** a deletion of data: Life never stored these events (C-106 §4 — Life presents them,
  Analytics owns them).

## 4. R2 — «My mirror» → «عدسة» / «Lens»

**The tab label and every user-visible mention** change in the 12 languages. Internal names (`mirror` keys,
`MirrorView`, test ids) are **not** renamed: that would be churn with no user effect.

**Inventory** (the implementation PR lists every hit and adds a test that no shown string keeps the old name):
- `t.life.v2.tabs.mirror` in the 12 dictionaries;
- `budget-copy` «… My mirror › Month» in the 12 languages;
- `cashflow-copy`, `memory-copy`, `mirror-copy`, `words-copy`: shown strings only, not comments;
- `e2e/redesign.spec.ts` and the unit tests that assert the label.

**Why «Lens».**
- The section's six tasks are: what happened (numbers), money (the month's cash flow), Life Memory (the person's own
  words), patterns in your days, what you learned, and what's next.
- «Lens» covers the most of them (4 fully, 2 in part).
- It is an ordinary Arabic word in an Arabic tab bar.
- It promises only what the section does: seeing more clearly what the person allowed.

**Rejected names, and why:**
- «رؤى» / Insights collides with «رؤيتك» (the vision) in My goals.
- PRISM's Arabic word «منشور» also means a social-media post.
- VAULT reads as a funds vault in Pi.
- TRACE / LIFTRACE read as tracking.
- Anything that suggests a «black box» that records everything contradicts Life's consent model.

**Labels proposed for review:**

| Language | Label |
|---|---|
| ar | عدسة |
| en | Lens |
| es | Lente |
| fr | Loupe |
| pt | Lente |
| tr | Mercek |
| ru | Линза |
| hi | लेंस |
| id | Lensa |
| vi | Lăng kính |
| ko | 렌즈 |
| zh | 透镜 |

The tab carries the short word. The section's heading may read **«Life Lens»** in English. In Arabic it reads
«عدسة» alone: a Latin brand in an Arabic heading breaks the line's direction.

## 5. Order and PRs

1. **PR 1 — R2, «عدسة» / «Lens»** (frontend only, plus the `CLAUDE.md` line for R3). It reaches only the owner while the switch is on
   for the owner alone. It is verified on the owner's phone first.
2. **PR 2 — R1** (the flag). With the config unchanged, it changes nothing for anyone.
3. **Before the switch:** one person with an **iPhone** opens Life in Pi Browser on the owner's account. It is a
   minute's check, and it removes the largest untested risk.
4. **The switch,** by the owner's decision:
   - Note the id of the production deployment **before** the switch. It is the rollback target.
   - Set `LIFE_REDESIGN_EVERYONE=true` on Production, then Redeploy.
   - Confirm the new deployment is READY, then read Vercel's runtime errors.
   - Watch the owner's readings over the following days.
   - **No other merge to `main` in that window** (§2), and the old design stays as the fallback.

**Gates for each PR:** typecheck, lint, vitest, build and Playwright with the e2e workflow's env, all locally. GitHub
Checks do not start while the account is locked for billing; the PR says so.

## 6. Settled with the owner

- **`EDGE_CONFIG`:** not set (checked 4 Dec). Env vars with Instant Rollback, by the owner's decision (§2).
- **Before the switch:** the iPhone check (§5), and the owner's go-ahead for the switch itself.
