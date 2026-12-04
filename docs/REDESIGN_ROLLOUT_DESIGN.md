# The redesign for everyone, «Insights», Activity removed — design (rev. 2, 4 Dec 2026) — **Draft**

**Status: Draft, for review.** Nothing here is approved. Code, merge, deploy and switching the redesign on for
everyone each need their own approval.

**Rev. 2 records the owner's decisions:**
- **3 Dec:** the redesign reaches **everyone at once**, not in stages.
- **4 Dec:** **Activity is dropped** from Life — not moved into Insights.

Rev. 1 proposed staged percentages and moving Activity; both are withdrawn.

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
| R2 | «My mirror» is renamed **Insights** (the owner's choice, 3 Dec) | copy, 12 languages |
| R3 | **Activity** is not carried into the redesign (the owner's decision, 4 Dec) | none in code — §3 |

No backend change, no API change and no new route. The old design is untouched and stays the fallback.

## 2. R1 — everyone

**Today:** `{ enabled, users }`. The redesign is shown only to a verified `pi_username` on the list; any doubt gives
the old design (P6). Without `EDGE_CONFIG` the config comes from the env vars `LIFE_REDESIGN_ENABLED` /
`LIFE_REDESIGN_USERS`.

**Proposed config** (Edge Config item `life_redesign`, or env `LIFE_REDESIGN_EVERYONE`):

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
- **Rollback:**
  - With Edge Config, set `everyone: false`. It takes effect on the next page load, with no deploy.
  - With env vars, the change needs a redeploy. Vercel's instant rollback is the faster path, but it brings back the
    whole previous deployment. **Whether `EDGE_CONFIG` is set in production is not known** — the owner checks it
    (§6).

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

## 4. R2 — «My mirror» → «Insights»

**The tab label and every user-visible mention** change in the 12 languages. Internal names (`mirror` keys,
`MirrorView`, test ids) are **not** renamed: that would be churn with no user effect.

**Inventory** (the implementation PR lists every hit and adds a test that no shown string keeps the old name):
- `t.life.v2.tabs.mirror` in the 12 dictionaries;
- `budget-copy` «… My mirror › Month» in the 12 languages;
- `cashflow-copy`, `memory-copy`, `mirror-copy`, `words-copy`: shown strings only, not comments;
- `e2e/redesign.spec.ts` and the unit tests that assert the label.

**Labels proposed for review:**

| Language | Label |
|---|---|
| ar | رؤى |
| en | Insights |
| es | Perspectivas |
| fr | Aperçus |
| pt | Insights |
| tr | İçgörüler |
| ru | Инсайты |
| hi | अंतर्दृष्टि |
| id | Wawasan |
| vi | Góc nhìn |
| ko | 인사이트 |
| zh | 洞察 |

**Open for the owner:** Arabic «رؤى», or the Latin word «Insights» on the Arabic screen. The recommendation is «رؤى»:
the tab bar is Arabic, and a Latin word in it breaks the line's direction.

## 5. Order and PRs

1. **PR 1 — R2** (frontend only, plus the `CLAUDE.md` line for R3). It reaches only the owner while the switch is on
   for the owner alone. It is verified on the owner's phone first.
2. **PR 2 — R1** (the flag). With the config unchanged, it changes nothing for anyone.
3. **Before the switch:** one person with an **iPhone** opens Life in Pi Browser on the owner's account. It is a
   minute's check, and it removes the largest untested risk.
4. **The switch:** `everyone: true`, by the owner's decision. Then:
   - Vercel runtime errors are read;
   - the owner's readings are watched over the following days;
   - the old design stays as the rollback.

**Gates for each PR:** typecheck, lint, vitest, build and Playwright with the e2e workflow's env, all locally. GitHub
Checks do not start while the account is locked for billing; the PR says so.

## 6. Needed from the owner before R1

- **Is `EDGE_CONFIG` set on Vercel's `tec-life` project?** A screenshot of Settings → Environment Variables with
  **names only, no values** is enough. Without Edge Config, a rollback needs a redeploy.
- **The Arabic label:** «رؤى» or «Insights» (§4).
