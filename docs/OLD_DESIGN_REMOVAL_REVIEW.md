# Removing the old design — the transition review (rev. 2, 10 Dec 2026) — **Draft**

> **Rev. 2 (10 Dec).**
> - **D-1 corrected.** Rev. 1 said the step's seven days were not in the redesign. They are: Lens › Week has shown
>   them as bars since 28 Nov. What was missing is smaller:
>   - the trend sentence;
>   - a label for each day, for screen readers.
>
>   Both are brought across by Tec-Life #165, which is open.
> - **The engineering decisions recorded** (§4a), on the owner's instruction to do what is right in engineering
>   («اعمل الصح هندسيا»):
>   - D-1: port, do not drop;
>   - T2: the gates before the fallback is removed.

**Status: Draft.** Nothing here is approved. No code changes with this document. Each step in §5 is its own PR and
its own approval; merge and deploy are separate decisions.

**What this is.** Two documents say the old design stays until a review:
- the owner's conditions (KB `memory/sessions/session-68.md` §6): «the current design stays available until the
  transition review passes»;
- `docs/REDESIGN_ROLLOUT_DESIGN.md` §3: removing Activity's route, hook and screen «belongs to the removal of the
  old design (its own later design)».

This is that review. It reads `main` at `1489f64` (10 Dec 2026), read-only.

## 1. The owner's five conditions, now

| Condition (session-68 §6) | State | Evidence |
|---|---|---|
| Budget and cash flow moved without losing a function | ✅ | The redesign has its own: `redesign/me/MeBudget.tsx` (A1) and `redesign/mirror/MirrorMoney.tsx` (A2), both Runtime Verified (rollout design §1). The old `Budget` and `Cashflow` in `components/Money.tsx` are used by the old `Home` only (§2.2) |
| No data or old operation lost | ⚠️ one entry point; two small gaps, fixed in #165 | **Data:** the old-only code keeps nothing of its own in the browser (its one storage read is the shared theme), and every write goes through BFF routes the redesign uses too. Activity's events were never Life's data (C-106 §4). **Operations:** §3 maps every old function. The trend sentence and the per-day labels were missing (D-1, ported by #165). Signed-out visitors still enter through the old shell (T1) |
| Tested on Android and Pi Browser | ✅ Android · ⚠️ iOS | The owner's phone, repeatedly (rollout design §1). iOS: not tested; accepted as a risk on 7 Dec, not passed (rollout design §7.4) |
| All 12 languages and RTL / LTR | ✅ | Rollout design §1: every copy module of the four tabs has the 12 languages; e2e checks Arabic right-to-left and English left-to-right. The admin readings are English and Arabic only, by design |
| The old design stays available until this review passes | ✅ today | `app/app/page.tsx` is still served: to signed-out visitors and expired sessions (T1), and to everyone if `LIFE_REDESIGN_EVERYONE` were turned off |

## 2. Inventory — what is the old design's alone

**Method.** A script built the import graph of `src` (tests excluded). It compared what `app/app/page.tsx` reaches
with what every other entry point reaches: every other `page`, `layout` and `route`, and the middleware. Then the
same at the level of named exports.

### 2.1 Files only the old design reaches (8 files, 1,275 lines)

| File | Lines | What it is |
|---|---|---|
| `src/app/app/page.tsx` | 143 | the old shell: five tabs, the top band, the session state |
| `src/app/app/components/Home.tsx` | 336 | Home: the focus goal, budget, cash flow, future, the step card, «Becoming» |
| `src/app/app/components/SettingsView.tsx` | 404 | Settings: profile, theme, language, focus, privacy switches, delete, admin readings, feedback, links, about, invite, log out |
| `src/app/app/components/StepToday.tsx` | 108 | the daily step card, with the last 7 days as dots |
| `src/app/app/components/Activity.tsx` | 98 | the Activity tab (dropped by the owner, 4 Dec) |
| `src/app/app/components/BottomNav.tsx` | 70 | the five-tab bar |
| `src/lib-client/format.ts` | 86 | relative dates, used by Activity |
| `src/lib-client/life/focus.ts` | 30 | Home's «closest to done» rule. The redesign has its own, `closestGoal` in `lib/life/today.ts` |

### 2.2 Exports in shared files that only the old design uses (5)

| Export | Used by | Tests |
|---|---|---|
| `useActivity` (`lib-client/life/useLife.ts`) | `Activity`, `Home` | `use-life-hooks.test.tsx` |
| `Budget`, `Cashflow` (`components/Money.tsx`) | `Home` | `money-ui.test.tsx`. `appLabel`, in the same file, is used by the redesign and stays |
| `FutureOnHome` (`components/Future.tsx`) | `Home` | — |
| `ProblemSessionEntry` (`components/ProblemSession.tsx`) | `page.tsx` | — |

### 2.3 Routes, tests and settings tied to it

- **BFF route:** `src/app/api/bff/life/activity/route.ts` (11 lines). Reached only through `useActivity`.
- **Unit tests of old-only code:** `step-today.test.tsx` (125 lines), `focus-goal.test.ts` (72),
  `activity-reputation-events.test.ts` (31) and `format.test.ts` (100). Also the old-only cases in
  `use-life-hooks.test.tsx` and `money-ui.test.tsx`.
- **e2e on the old design.** The e2e user is not on the redesign list (`e2e.yml`: `LIFE_REDESIGN_USERS: e2e_redesign`), so these run against the old shell:
  - `life.spec.ts`, 6 tests: the empty focus and the tabs; a goal added, logged and reaching its target; a budget
    cap on Home and the cash flow's unknown side; a goal proposed by TEC AI; a skill on the ladder; `/app` opening
    on the sign-in button;
  - `session.spec.ts`, 3 tests: the conversation; keeping a summary; keeping full conversations;
  - `touch-targets.spec.ts` and `app.spec.ts`: touch sizes, zoom, the homepage and login.
  - `redesign.spec.ts` (22 tests) covers the redesign.
- **The switch:** `src/lib/server/design-flag.ts`, the `/app` layout's choice, and the env vars
  `LIFE_REDESIGN_ENABLED`, `LIFE_REDESIGN_USERS` and `LIFE_REDESIGN_EVERYONE`.

## 3. Function by function — where each old function is in the redesign

| Old | Function | In the redesign |
|---|---|---|
| Home | start or continue a conversation | Today |
| Home | the focus goal (closest to done) | My goals › «closest to done» (`closestGoal`) |
| Home | budget | Me (`MeBudget`) |
| Home | cash flow | Lens › Month (`MirrorMoney`) |
| Home | the future / vision | My goals (`VisionSummary`) |
| Home | the step of the day: did it / partly / not yet | Today (`setStepToday`), with the week in words (`today-week`) |
| Home | the last 7 days | Lens › Week, as bars (since 28 Nov). Each day's label for screen readers: added by #165 (D-1) |
| Home | the week compared with the week before («More than the week before (1).») | Today, beside the week. Added by #165 (D-1) |
| Home | «Becoming» | Me (`Becoming`, reused) |
| Home | Life Pro | Me (`LifePro`, reused) |
| Goals | goals, steps, π log | My goals (`GoalsView`, `GoalSheet`) |
| Skills | skills on the ladder | Me (`Skills`, reused) |
| Activity | the person's TEC events | **dropped** by the owner, 4 Dec (rollout design §3) |
| Settings | profile, theme, language, focus | Me › settings («the same controls and stores as today's Settings», `MeView`) |
| Settings | privacy switches, the live intent window | Me › Privacy (`MePrivacy`, every category the old screen had) |
| Settings | delete my Life data | Me (`MeDeleteCard`: «moved as it was», the same `purgeLifeData`) |
| Settings | admin readings | Me (`AdminReadings`) |
| Settings | feedback, links, about, invite, log out | Me › more |

## 4. Findings — what the removal must deal with

**T1 — the sign-in door is the old shell's today.**
- The layout gives the redesign only to a signed-in person: `resolveDesign` answers `no_token` or `bad_token` with
  the old design.
- So a signed-out visitor, or anyone whose token has expired, opens `/app` on the old shell and its `SignInGate`
  (C-123 §10).
- Removing `page.tsx` means the layout must render `NewApp` for them too. `NewApp` already wraps itself in
  `SignInGate`, but that path has not served signed-out visitors in production.
- This changes the entry door, so the PR cites C-123 and names the law it keeps. The e2e test «/app opens on the
  sign-in button» must pass on `NewApp`.

**T2 — the rollback changes.**
- Today `LIFE_REDESIGN_EVERYONE=false` and a redeploy sends everyone back to the old design (rollout design §7.6).
- After the removal there is no other design to fall back to. A rollback is Vercel's Instant Rollback to a
  deployment from before the removal, which also undoes every later change.
- **The owner decides** whether that is acceptable.

**D-1 — the step card's two missing sentences (corrected in rev. 2).**
- The old card showed the last seven days as dots, the week in words, and a trend against the week before.
- In the redesign:
  - the seven days are in Lens › Week, as bars, but hidden from screen readers (`aria-hidden`);
  - Today has the week in words, without the trend.
- **Decided (§4a): port, do not drop.** Tec-Life #165, open, does both:
  - Today says the trend, in the old card's words (`stepCopy`, 12 languages);
  - Lens's bars become one image labelled with every day and its answer.

**T3 — iOS.**
- Today an iOS break could still be sent back to the old design by the switch.
- After the removal it cannot. The untested risk (rollout design §7.4) grows, which is a reason for the iPhone check
  before the removal.

**T4 — observing the one design.**
- F2 (Tec-Life #162, browser errors) and F3 (Tec-Life #163 and tec-core-backend #580, the redesign counted) are
  open, not merged.
- Without F2, a break after the removal is seen only as a complaint. Recommended: F2 deployed before the removal.

**T5 — e2e coverage.** The tests in §2.3 run on the old shell. Unless they are ported to the redesign first, the
removal deletes coverage of goals, π logging, the budget cap, the TEC AI goal, skills, the sign-in door and the
coach session. Several may already have equivalents in `redesign.spec.ts`. The porting PR says which.

**T6 — what becomes dead.**
- `design-flag.ts`, the layout's choice and the three env vars.
- The env vars are removed on Vercel only by a separate approval: that is a production change.

**T7 — documents.**
- Tec-Life `CLAUDE.md`: the Activity slice line.
- KB C-02 row 37, and the rollout design's status.

## 4a. Decisions (rev. 2, 10 Dec, on the owner's instruction)

- **D-1: port, do not drop.** Condition 2 is «no old operation lost». Keeping it whole is cleaner than an exception
  to it, and the port is small (#165).
- **T2: the fallback is removed only behind gates.** The old design is the only rollback that changes one thing.
  After it goes, a rollback is Vercel's Instant Rollback, which also undoes every later change. That is accepted
  only once **all** of these hold:
  1. **F2 deployed,** and its log (`[life/client-error]`) read for **7 days** with no error from the redesign left
     unexplained.
  2. **The iPhone check done** (T3): one person, Pi Browser on iOS, the four tabs and the sign-in door.
  3. **e2e ported** (T5): every test in §2.3 runs on the redesign, or is matched to one that does.
  4. **The door changed and checked** (T1, step 2 of §5), signed out on the owner's phone, before any code is
     deleted.

  Until all four hold, the old design stays, unreached by signed-in people but in the tree.
- These decide **what is right to do**. They approve no merge and no deploy; each step still needs the owner's word.

## 5. Proposed order — each a separate PR and a separate approval

0. **Before anything:**
   - ~~decisions on T2 and D-1~~ — decided, §4a;
   - #165 (D-1);
   - the iPhone check (T3);
   - F2 merged and deployed (T4).
1. **PR 1 — e2e on the redesign** (T5). Tests only, no product change. Each old test is ported, or matched to its
   redesign equivalent.
2. **PR 2 — the door** (T1). The layout renders `NewApp` for every visitor, signed in or not; `page.tsx` stays in
   the tree, unreached.
   - It cites C-123.
   - It is checked on the owner's phone signed out, and in Pi Browser.
   - It changes the switch's meaning, so the rollout design's rollback table is updated with it.
3. **PR 3 — the removal.** It deletes:
   - the 8 files of §2.1 and the 5 exports of §2.2;
   - `/api/bff/life/activity`;
   - their unit tests;
   - `design-flag.ts` and the layout's choice.

   It also updates the `CLAUDE.md` line (T7).
4. **Ops, separately approved:** remove `LIFE_REDESIGN_*` from Vercel (T6). Then the KB: C-02 row 37 and the
   session record.

## 6. Not changed

No code, no setting, no variable, no deployment. The old design is still served exactly as before.
