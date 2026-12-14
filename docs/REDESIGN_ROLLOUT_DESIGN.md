# The redesign for everyone, «Lens», Activity removed — design (rev. 6, 8 Dec 2026) — **Draft**

**Status: Draft, under review after the fact.** Nothing here is approved. Code, merge, deploy and switching the
redesign on for everyone each needed their own approval.

> **Rev. 5 (8 Dec) — what happened, recorded as it happened (§7).** The switch was turned on **before** this document
> was reviewed and **without** the iPhone check of §5. The review now under way (8 Dec) is a review **after the
> switch**. It is **not an approval after the fact**, and nothing in this document turns the switch into an approved
> step. Sections 1 – 6 are rev. 4's text, unchanged, so the plan and what was done can be compared; §7 is new.
>
> **Rev. 6 (8 Dec):** F1 fixed by #158 (merged and deployed); the merge ends §2's «no other merge» window, which
> changes what each rollback undoes (§7.6).

**Rev. 3 records the owner's decisions:**
- **3 Dec:** the redesign reaches **everyone at once**, not in stages.
- **4 Dec:** **Activity is dropped** from Life — not moved into the section.
- **4 Dec:** «My mirror» is renamed **«عدسة» / «Lens»**, not «Insights». The names were compared against the section's six tasks (§4).
  The section's function is unchanged; turning it into a complete record is a separate subject.
- **4 Dec:** **no Edge Config.** The switch stays on env vars, and the rollback is Vercel's instant rollback (§2).

Rev. 1 proposed staged percentages and moving Activity, and rev. 2 used «Insights»; all three are withdrawn.

**Why** (rev. 4's words, true on 3 Dec; see §7 for now). The four-tab redesign (`NewApp`) is on `main` and in production, but it is switched on for **the owner only**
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

## 7. After the switch — rev. 5 (8 Dec 2026)

### 7.1 What was planned and what happened

| §5 step | Planned | What happened | Evidence |
|---|---|---|---|
| PR 1 — «Lens» | merge, verify on the owner's phone | #156 merged 4 Dec 04:35 UTC (`cd9f733`), deployed `dpl_7nS7…` | GitHub; Vercel's deployment list |
| PR 2 — `everyone` | merge; with the config unchanged, no effect | #157 merged 4 Dec 08:18 UTC (`f575b92`), deployed `dpl_13qMYUQp…` 08:18:55 UTC, READY | GitHub; Vercel's deployment list |
| Review of this document | before the switch | **not done** before the switch; the review began 8 Dec | — |
| iPhone check | before the switch | **not done.** The owner has no iPhone and knows no one with one (7 Dec) | KB `session-69.md` §52 |
| The owner's go-ahead for the switch | before the switch | the switch was set by the owner; no written go-ahead after a review exists | — |
| Note the rollback target's id | before the switch | **not recorded** | — |
| Set `LIFE_REDESIGN_EVERYONE=true`, Redeploy | — | the variable is set (Production and Preview); **added 4 Dec, the hour not known** | the owner's screen, 7 Dec |
| Confirm READY, read runtime errors | right after | READY confirmed **8 Dec**; runtime errors first read **8 Dec** (§7.3) | Vercel, read-only |
| Watch the readings for days | after | not recorded | — |
| No other merge to `main` in the window | after | **held**: `main`'s last commit is still `f575b92` (8 Dec) | GitHub |

**The order designed was Review → Approval → Execution. What happened was Execution, then Review.**

**When the switch took effect.** Vercel lists two production deployments a minute apart:
- `dpl_4NqqNN1J…` at **08:17:58 UTC**, a redeploy of `cd9f733`, #156's code, which has no `everyone`;
- then `dpl_13qMYUQp…` at **08:18:55 UTC**, #157's code.

That order fits «set the variable, then redeploy». But only #157's code can read the variable, and no production
deployment followed it, while other accounts saw the redesign on 7 Dec. So the redesign has been on for everyone
**at the latest from 7 Dec**. «From 08:18:55 UTC on 4 Dec» is an **inference**, and nothing here relies on it.

### 7.2 Rollback — a candidate, not a tested target

- **Vercel marks `dpl_4NqqNN1J…` (`cd9f733`) as a rollback candidate.** An Instant Rollback to it would be expected to:
  - put everyone back on the current design, because that code cannot read `everyone`;
  - keep the redesign, with «Lens», for the owner.
- That is **expected from the code, not observed.** No rollback has been run, and none is proposed here.
- `dpl_4NqqNN1J…` is therefore a **candidate rollback target**. It is not an approved one, and not a tested one.
- **The code-neutral rollback** is `LIFE_REDESIGN_EVERYONE=false` (or removing it), then Redeploy. Unit tests cover
  the parsing (`design-flag.test.ts`, local only). It has not been run in production.
- Either rollback is its own decision, with its own approval.

### 7.3 Findings after the switch

**F1 — expected refusals are logged as errors, now for every person who opens Me.**
- `MeView` mounts `AdminReadings` with no condition.
- `AdminReadings` mounts three readings at once, and each one requests its own admin route. The service answers 403
  to anyone who is not an admin; that refusal is correct (P6).
- `admin-readings.test.tsx` pins the behaviour: «not an admin (403 ×3)».
- `forwardLife` (`src/lib/bff/lifeGateway.ts`) writes
  `console.error('[bff/life] gateway error:', status, method, gatewayPath)` for **every** non-2xx answer, 403
  included. So each refusal becomes a runtime error in Vercel. `patterns/days` goes through the same function, so a
  consent-off 403 is logged the same way.
- Vercel's runtime errors since 4 Dec 08:18 UTC (read 8 Dec) show the three admin routes' 403s and `patterns/days`'
  403s, last seen 7 Dec 16:09 UTC, the time of the owner's test with other accounts.
- Before `everyone`, this reached the owner only. Now it reaches everyone who opens Me: three extra gateway calls
  each time, and error groups that can hide a real error.
- **No security issue:** the service refuses, and nothing is shown.
- **Fix:** a separate PR, not this document. Its constraints:
  - the service stays the only authority on who is an admin;
  - the screen must not become a source of permissions;
  - an expected 403 is classed as a refusal, not as a gateway error.

**F2 — errors in the browser are not observed anywhere.**
- `src/lib/observability/reportError.ts` writes through the local logger only. Sentry is a commented-out adoption
  point.
- No production code calls `reportError`.
- Vercel's runtime logs hold server errors only.
- So an error in WebKit, or any JavaScript error in the page, reaches no log Life can read. The only signal is a
  person who complains.
- **Recorded as a gap.** Life has no front-end error monitoring, and nothing here claims otherwise.

**F3 — the server cannot tell how many people saw the redesign.**
- The `/app` layout logs `on_list` and `no_secret` only. It does not log `everyone`, on purpose: once it is on, that
  would be one line per request.
- So no server log answers «how many people got the redesign». Adoption, and D5, cannot be read from the logs.

### 7.4 Risk carried, not closed

- **iOS / WebKit:** no check exists. The owner accepted the risk on 7 Dec (KB `session-69.md` §52).
  - With F2, an iOS break would show only as a complaint.
  - The owner's stated trigger for a rollback is such a complaint.
  - Many iOS users at once (a campaign or Round 3) would make it (b): back to the owner only.
- **This is an accepted risk. It is not a passed check.**

### 7.5 What closing this review needs

- This rev. 5, reviewed.
- ~~F1 fixed in its own PR, reviewed.~~ **Done (rev. 6, §7.6):** #158, reviewed in two rounds, merged and deployed.
- A decision on the rollback target. Approve `dpl_4NqqNN1J…` as the target, or name another one. **No rollback is run
  to test it.** Rev. 6: after #158, see §7.6 for what each candidate now undoes.
- F2 and F3 stay recorded as gaps until a separate decision addresses them.

### 7.6 Rev. 6 — F1 fixed; the rollback after it (8 Dec)

**F1, fixed: Tec-Life #158.**
- Reviewed in two rounds. Round 1, on `19dccc56`, was Request Changes: a 200 whose body the parser refuses must still
  let the other two readings be asked. Round 2, on `a49a2627`, was approved.
- Merged by the owner's order: squash `e848142a`.
- Deployed: `dpl_8fFHd7ohQZKbh9Zctz7kFhETJYJx`, READY on production. Vercel built it from that SHA, so here the
  deployment is tied to the commit by Vercel itself.
- What it changes:
  - Me asks the step-days reading first. It asks the other two only after the service answered it as an admin's
    request is answered (200, or `503 DELETION_OPEN`).
  - A 403 that passes through `lifeGateway` (any Life route, not only the admin ones) is logged with `console.info`
    as `authorization_denied`. 401, 5xx and network failures stay errors.
  - Nothing in the service's permissions changed.
- Checks: local only. GitHub's checks were not started («account is locked due to a billing issue»).

**Runtime Verified, 8 Dec**, on two accounts and in a 23-minute window. This is not a measure across everyone.
- **The owner's account (admin):** «قراءات الإدارة» shows after Settings, with the three readings in their order.
- **Another account (not an admin):** Settings is followed directly by «Help, links and about». There is no admin
  section.
- **Vercel, for that deployment, 08:35 – 08:58 UTC (read-only):**
  - no runtime errors;
  - two `bff/life` lines, 08:47:47 and 08:55:31, both at `info`:
    `[bff/life] authorization_denied: 403 GET /api/identity/life/admin/step-days-distribution`;
  - one admin request per opening of Me by the non-admin account, and none to `session-counts` or `outcomes`.

**The «no other merge» window of §2 has ended.**
- §2 kept the Instant Rollback clean on one condition: no other merge to `main` after the switch.
- #158 is that merge. `main` is now `e848142a`, not `f575b92`.

**What each rollback undoes now:**

| Rollback | Undoes | Note |
|---|---|---|
| Instant Rollback to `dpl_4NqqNN1J…` (`cd9f733`, the candidate of §7.2) | the switch, **and #157, and F1 (#158)** | everyone but the owner back on the current design, whose Settings asks two admin readings: for a non-admin, 2 × 403 logged as errors per opening, as before #158 (the owner, on the list and an admin, gets 200s) |
| Instant Rollback to `dpl_13qMYUQp…` (`f575b92`, #157) | F1 (#158) only | **the switch is expected to stay on**, provided that deployment captured `LIFE_REDESIGN_EVERYONE=true` when it was built. Its env has not been read (the hour the variable was added is not known, §7.1). Other accounts seeing the redesign on 7 Dec, while it was the active deployment, is consistent with that, but is not a reading of its env |
| `LIFE_REDESIGN_EVERYONE=false` (or removed), then Redeploy | the switch only | keeps #157 and F1; the only rollback that undoes the switch alone now; needs a build |

**For §7.5's decision:**
- `dpl_4NqqNN1J…` is no longer a switch-only rollback. Approving it as the target means accepting that it also
  undoes F1.
- **The env rollback is now the one that undoes the switch alone.** Its cost is a build, about two minutes.
- Neither has been run, and none is proposed here.
- Any further merge to Tec-Life's `main` changes this table again.

