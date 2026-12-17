# T1 — the sign-in door moves to the redesign

> **Status:** Draft, 11 Dec 2026. Nothing here is built, merged, deployed or approved.
> **Source:** `docs/OLD_DESIGN_REMOVAL_REVIEW.md` §4 (T1) and §5 step 2 ("PR 2 — the door").
> **Cites:** KB C-123 §14 (the door) and §10 (an app signs itself in). §8 says which laws the change keeps.

## 1. The problem

Today `/app`'s layout (`src/app/app/layout.tsx`) calls `resolveDesign(token)` and renders the redesign (`NewApp`)
only for a **signed-in** person. `decideDesign` (`src/lib/server/design-flag.ts`) answers `legacy` whenever the
token cannot be verified:

| Visitor | `reason` | Design today |
|---|---|---|
| No `tec_access_token` (signed out, first visit) | `no_token` | **old** → its `SignInGate` |
| A token that does not verify or has expired | `bad_token` | **old** → its `SignInGate` |
| No `JWT_SECRET` on the server | `no_secret` | old, for everyone |
| A verified token, `everyone` on | `everyone` | **new** |

So the door, the first screen a new Pioneer sees, is still the old shell's. The old design cannot be removed
while it is the door (removal review §4, T2 gate 4).

There is a second effect. A person whose token has expired gets the **old** shell on that load. The gate's own
check (`/api/auth/me`) may then renew the session, and the next load shows the **new** shell. One person can see
both designs a minute apart.

## 2. The change: `everyone` means everyone

`everyone: true` will cover the door too. Every rule below lives in `decideDesign`:

| Config | Token | Design after the change | Reason |
|---|---|---|---|
| none / unreadable | any | old (unchanged) | `no_config` |
| `enabled: false` | any | old (unchanged) | `switch_off` |
| `enabled`, `everyone: true` | **none** | **new** | `everyone_door` (new) |
| `enabled`, `everyone: true` | **does not verify / expired** | **new** | `everyone_door` (new) |
| `enabled`, `everyone: true` | verifies | new (unchanged) | `everyone` |
| `enabled`, `everyone: true`, **no `JWT_SECRET`** | a token | old (unchanged) | `no_secret` |
| `enabled`, `everyone: true`, no `JWT_SECRET` | **none** | **new** | `everyone_door` |
| `enabled`, list only (`everyone` off) | none / bad | old (unchanged) | `no_token` / `bad_token` |
| `enabled`, list only | verifies, on the list | new (unchanged) | `on_list` |
| `enabled`, list only | verifies, not on the list | old (unchanged) | `not_on_list` |

**Why each row is what it is:**
- **List-only mode keeps the old door.** Without a verified name we cannot know whether a visitor is on the
  list, and the list exists to show the redesign to named testers only.
- **A token present with no `JWT_SECRET` stays old.** That is a server that cannot check tokens, which is a
  doubt (P6). A visitor with **no** token needs no check: whoever they are, `everyone` means they get the
  redesign's door. In both cases the gate, not the layout, decides whether the app opens.
- **The design is not access.** `NewApp` renders nothing of the app before `SignInGate` lets it through (§4).
  Giving the redesign to a visitor with a bad token gives them the redesign's **door**, nothing more.

The `everyone_door` reason is not logged, like `everyone`: once it is on, it is every request.

## 3. Rollback: the switch keeps its meaning

| Rollback | Effect after this change |
|---|---|
| `LIFE_REDESIGN_EVERYONE=false` + redeploy | Everyone, signed in or out, gets the old design and its door again, exactly as before the rollout |
| Vercel Instant Rollback to the deployment before this PR | Signed-out visitors get the old door; signed-in people keep the redesign |

`docs/REDESIGN_ROLLOUT_DESIGN.md` §7.6 (the rollback table) is updated in the same PR with these two rows.
`page.tsx` stays in the tree, unreached while `everyone` is on. It is removed only in PR 3, behind the T2 gates.

## 4. What a signed-out visitor sees and loads

`NewApp` renders a header band, then `SignInGate`. Everything else is **inside** the gate: the four tabs, the
session, the drawer, `GoalPrefillReader`. The gate is the **same component** the old shell uses
(`src/app/app/components/SignInGate.tsx`), so the door's behaviour does not change:
- **`/api/auth/me` not answered yet** → neither the gate nor the app, so no gate flashes at a member.
- **401** → the **Sign in with Pi** button and the "through the Hub" link.
- **200** → the app.

The button runs `selfSignIn({ force: true })`. Its fallback goes to the Hub, and the Hub returns to this exact page.

**Code that runs before the gate in `NewApp`, and what each does for a signed-out visitor:**

| Hook | Network | Signed out |
|---|---|---|
| `useTranslation`, `usePiAuth` | none | as in the old shell |
| `useSubscription` | `/api/bff/subscription` → 401 | the old shell makes the same call |
| `useDesignMarker('new')` (F2) | none | a browser error on the door now reports `design: new` |
| `countRedesignSeenToday()` (F3, **#163, not merged yet**) | `POST …/session/count` | **must not run** (D-T1-1) |

**D-T1-1 — F3 counts signed-in people only.** #163 calls the count from `NewApp`'s `useEffect`, outside the gate.
With this change a signed-out visitor would send `r_seen` on every load and get a 401. A 401 is in #163's release
set, so nothing would be double-counted, but every visit would make a request that can never count. The fix is to
call the count from a small component **inside** `SignInGate`, so it runs only once the app has opened.
- Either #163 is amended **before** it merges (21 Dec or later). This is the preferred order: it changes 3 lines
  and one test.
- Or the T1 PR does it, if #163 merges first.

## 5. Unchanged

- **Hub navigation (ADR-007) and the hub-entry flag:** `SignInGate` and `selfSignIn` are untouched, and a
  Hub-signed visit arrives with a session (C-123 §12 · §13), so it never sees the door.
- **No redirect.** The door is a render decision. A page load never leaves the origin (C-123 §7 · §9 · §11).
- **No cookie is read, set or renamed by this change.** The layout reads `tec_access_token`, as today.
- **`middleware.ts`** is unchanged.
- **The old shell's code** stays as it is.

## 6. Tests

**Unit (`src/__tests__/design-flag.test.ts`):**
- Every row of §2's table, each as its own case.
- In particular: `everyone` on + no token → `new` / `everyone_door`.
- `everyone` on + expired token → `new`.
- `everyone` on + a token + no secret → `legacy` / `no_secret`.
- List only + no token → `legacy` / `no_token`.
- The switch off → `legacy`, with the token not opened.

**Unit (layout, `src/__tests__/design-layout.test.tsx`):**
- A signed-out request renders `NewApp` when `everyone` is on.
- It renders `children` when list-only.

**e2e:** the suite's server runs list-only (`LIFE_REDESIGN_ENABLED` + `LIFE_REDESIGN_USERS`), and the old-design
specs sign in with unverifiable tokens. A server with `everyone` on would move them to the redesign. So the door
gets **its own config**, `playwright.door.config.ts`: its own port, its own server, with `LIFE_REDESIGN_EVERYONE=true`,
running a new `e2e/door.spec.ts`. It checks:
1. **Signed out:** `/app` → `main[data-design="new"]` and the **Sign in with Pi** button. Nothing of the app shows:
   no tab bar, no goals, no Today.
2. **Expired token:** the same.
3. **Arabic and Pi Browser width:** the button is at least 44×44, and nothing scrolls sideways.
4. **No `r_seen` request from a signed-out page** (with D-T1-1).
5. **A signed-in token** → the four tabs. The control case.

`e2e/life.spec.ts`'s `/app opens on the sign-in button` keeps passing on the list-only server.
`.github/workflows/e2e.yml` runs both configs (once CI can start again).

## 7. Checks on a phone (the owner, after deploy, separately approved)

1. **Signed out in Pi Browser** (Me › Log out, then open Life). Expect the redesign's band and **Sign in with Pi**.
   Pressing it gives the four tabs, signed in. Then reload: still the redesign.
2. **From the Hub's grid:** arrives signed in, with no door (§12 · §13).
3. **On iPhone (T3), if available:** the same as step 1.

**What counts as a failure:**
- the old shell appears for a signed-out visitor while `everyone` is on;
- the gate flashes at a signed-in member;
- the button does nothing.

A failure means the rollback in §3.

## 8. C-123 — the laws it keeps

- **§14, the door:** its three states and its button are unchanged. The only change is which shell draws the
  band around the button.
- **LAW 2:** the button ends in the same `sso-callback` 200 landing (§10). No new code sets a cookie.
- **Not a redirect guard (§7 · §9 · §11):** the server still chooses a shell, never a destination.
- **§12 · §13:** a Hub-signed visit still never sees the door.

## 9. The PR this design leads to

**PR 2 — the door.** Product code:
- `design-flag.ts`: `decideDesign` plus the `everyone_door` reason;
- the D-T1-1 move, if it is not already in #163.

Tests:
- the unit tests in §6;
- `e2e/door.spec.ts` and `playwright.door.config.ts`;
- `e2e.yml`.

Docs:
- `REDESIGN_ROLLOUT_DESIGN.md` §7.6;
- `OLD_DESIGN_REMOVAL_REVIEW.md` T1 → "built, awaiting the phone check".

**Merge order:** after #163 (or with D-T1-1 inside it), and after F2's 7-day read (about 18 Dec), so that any new
`design: new` error on the door is not mistaken for an old one. Each merge and deploy is the owner's decision.

## 10. Not decided here

- **The removal itself (PR 3)** and the T2 gates, which are unchanged.
- **Whether a signed-out visit should show anything beyond the button**, such as a one-line value statement.
  Today it does not. That is a product question, not part of T1.
