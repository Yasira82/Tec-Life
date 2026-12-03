# The redesign for everyone — rollout, «Insights», Activity — design (rev. 1, 3 Dec 2026) — **Draft**

**Status: Draft, for review.** Nothing here is approved. Code, merge, deploy and each rollout stage need their own
approval.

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
| iOS | ⚠️ Not tested. #154 showed that an older WebKit can break a whole module |
| Parity with the old design | ❌ **Activity** (the person's own events from Analytics, C-106 §4 slice 2) has no place in the redesign — §3 |

## 1. Scope

| # | Change | Layer |
|---|---|---|
| R1 | `design-flag.ts`: a **percentage** and an **everyone** mode next to the name list | server (the `/app` layout) |
| R2 | «My mirror» is renamed **Insights** (the owner's choice, 3 Dec) | copy, 12 languages |
| R3 | **Activity** moves into Insights | frontend |

No backend change, no API change and no new route. The old design is untouched and stays the fallback.

## 2. R1 — who gets the redesign

**Today:** `{ enabled, users }`. The redesign is shown only to a verified `pi_username` on the list; any doubt gives
the old design (P6). Without `EDGE_CONFIG` the config comes from the env vars `LIFE_REDESIGN_ENABLED` /
`LIFE_REDESIGN_USERS`.

**Proposed config** (Edge Config item `life_redesign`, or env):

```json
{ "enabled": true, "users": ["name", "..."], "percent": 10, "everyone": false }
```

**Decision order:**
1. Every rule that exists today runs first, unchanged.
2. Then a name on `users` gets the redesign. Otherwise `everyone: true` gives it.
3. Otherwise the person is **in the percentage** when `bucket(name) < percent`.
4. Otherwise the person gets the old design.

**Rules:**
- **A verified token is still required.** No token, a bad token or no secret gives the old design, as today. The
  percentage is never applied to an anonymous visitor.
- **`bucket(name)`** = the first 4 bytes of `SHA-256("life_redesign:" + normalized pi_username)`, read as an
  unsigned integer, mod 100.
  - It is stable: a person stays in the same design from one visit to the next.
  - It needs nothing stored, and it is computed on the server only.
- **Parsing is strict, and any doubt gives the old design.** `percent` must be an integer from 0 to 100, and
  `everyone` a boolean. A bad value makes the whole config invalid, which gives everyone the old design. An absent field means 0 / false, so today's config keeps working unchanged.
- **Reasons** (logged, never shown, never a name): add `in_percent`, `everyone` and `not_in_percent`.
- **Rollback:**
  - With Edge Config, set `percent: 0` or `everyone: false`. It takes effect on the next page load, with no deploy.
  - With env vars, the change needs a redeploy. Vercel's instant rollback is the faster path. **Whether
    `EDGE_CONFIG` is set in production is not known** — the owner checks it (§6).

**Stages** (each needs its own approval, and each stage is read for at least 3 days before the next):

| Stage | Config | Read before the next stage |
|---|---|---|
| S1 | `users`: a few real people the owner names | They use it on their own phones (Android and, if possible, iOS); no error in Vercel runtime logs |
| S2 | `percent: 10` | Vercel runtime errors; the owner's readings (sessions started / reached the end) do not drop |
| S3 | `percent: 50` | same |
| S4 | `everyone: true` | same; the old design stays as the rollback until the owner decides to remove it (separate design) |

**Tests:** the parse table (valid, out of range, a float, a string, absent fields), the stable bucket (same name gives
the same bucket), the order (`users` before `everyone` before `percent`), and every existing doubt case still giving
the old design.

## 3. R3 — Activity in Insights

The old design's Activity tab lists the person's own recent events from Analytics (`GET /api/bff/life/activity`,
own-scope). It is the only old-design screen with no place in the redesign.

- **Where:** a folded section, «Your activity in TEC», at the end of Insights, after «What's next».
  - It is not period-bound, like Life Memory.
  - It is folded because it is reference, not a reflection.
- **What it shows:** the old component's content — events grouped by day, the event name in the screen's language,
  and the π amount when the event has one. The amount and the dates use the screen's digits (#154).
- **One correction:** the old component shows the same «nothing yet» text when the read **fails** as when the list is
  **empty**. Here a failed read says so, with a retry, and is never shown as «nothing».
- **Reads:** none new. The same BFF route, and still own-scope only (C-106 §4).
- **Tests:** empty, failed with a retry, a list grouped by day, Arabic digits, and folded by default.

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

1. **PR 1 — R2 + R3** (frontend only). It reaches only the owner while the switch is on for the owner alone. It is
   verified on the owner's phone first.
2. **PR 2 — R1** (the flag). With the config unchanged, it changes nothing for anyone.
3. **Then the stages S1 → S4**, each its own decision.

**Gates for each PR:** typecheck, lint, vitest, build and Playwright with the e2e workflow's env, all locally. GitHub
Checks do not start while the account is locked for billing; the PR says so.

## 6. Needed from the owner before R1

- **Is `EDGE_CONFIG` set on Vercel's `tec-life` project?** A screenshot of Settings → Environment Variables with
  **names only, no values** is enough. Without Edge Config, a rollback needs a redeploy, and that weakens every stage.
- **The S1 names**, when S1 is reached.
