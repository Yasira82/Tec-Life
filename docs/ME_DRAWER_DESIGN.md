# «Me» made short; the side menu made like a chat app's

> **Status:** Design approved by the reviewer and merged by the owner (#170, `2df0035`, 11 Dec 2026).
> Implementation: #171, under review — not merged or deployed.
> **Owner's request (11 Dec):** «Me» is too long and not organised; move its parts into the ☰ menu, organised like
> ChatGPT's side menu.
> **Decisions fixed by the owner on review of the plan (11 Dec):** §2 (D-M1 – D-M3) and the list in §1.
> **Code read:** Tec-Life `main` `1fe53d8`: `redesign/NewApp.tsx`, `redesign/me/*`, `redesign/today/TodayView.tsx`,
> `redesign/Sheet.tsx`, `components/JourneyDrawer.tsx`.

## 1. The decisions, as fixed

- **Four tabs, no fifth.** This is a change of layout inside the redesign, not of navigation.
- **☰ sits in the header of all four tabs.** It is removed from the coach card on Today.
- **The menu opens from the reading side:** the right in Arabic, the left in English (`insetInlineStart`).
- **Every interactive element is at least 44×44.**
- **Nothing is read before it is opened.** The menu reads nothing until it opens, and each sheet reads nothing until
  it opens.
- **One Settings destination.** It is opened from the menu's ⚙️ and from Me's «All settings».
- **«Delete my Life data» stays the last action before «Log out».**
- **The old design is not touched**, and T1 is not changed.

## 2. The owner's three decisions

- **D-M1 — the budget stays in «Me».** This is A1's decision: Me is where caps are set and reviewed, and Lens ›
  Month only shows the cash flow. The budget is not linked to goals.
- **D-M2 — «Me» stays a tab, made short:**
  - who I am, and «من أصبح»;
  - a summary of my skills;
  - my journey's counts;
  - the budget;
  - **«All settings»**, which opens Settings.
- **D-M3 — «Your words return» and «Patterns in your days» go under privacy.** There is one sheet, «Privacy and what
  the coach reads», with three **separate** sections inside it: what TEC AI may read, your words return, and patterns
  in your days. It is one way in. Their consents and their data are **not** merged: each section keeps its own
  switch, its own store and its own consent category, exactly as today.

## 3. Where every part of today's «Me» goes

| Today in «Me» (`MeView.tsx`) | After |
|---|---|
| Identity + `Becoming` | **Me** (stays) |
| My skills (list + «Manage» → skills sheet) | **Me**: a short summary (the first 3, then «+N»), and «Manage» → the same skills sheet. **Menu**: «My skills» → the same sheet |
| My journey (counts + «Open») | **Me**: the counts (stays). **Menu**: «My journey» → the journey list (§4) |
| `MeBudget` | **Me** (stays, D-M1) |
| `MePrivacy` | **Menu → «Privacy and what the coach reads»**, section 1 |
| `MeWords` | the same sheet, section 2 (D-M3) |
| `MePatterns` | the same sheet, section 3 (D-M3) |
| `LifePro` | **Menu → «Life Pro»** → a sheet |
| Settings (theme, language, focus) | **Settings** (from ⚙️ and from «All settings») |
| `AdminReadings` | **Settings**, folded, as today. It draws nothing unless the service lets one show |
| «More» (feedback, links, about, invite) | **Settings**, folded, as today |
| `MeDeleteCard` | **Settings**, last before «Log out» |
| «Log out» | **Settings**, last |

Nothing is removed and nothing is duplicated except the skills summary. That summary is a view of the same list, not
a second editor.

## 4. The menu

```
┌──────────────────────────────────────┐
│ ＋ New conversation                    │   the one primary action (gold)
├──────────────────────────────────────┤
│ 🧭 My journey                          │   the summaries (today's JourneyView summaries)
│ 🎯 My skills                           │   → skills sheet
│ 🔒 Privacy and what the coach reads    │   → privacy sheet (D-M3)
│ ⭐ Life Pro                             │   → Pro sheet
├──────────────────────────────────────┤
│ Conversations                          │   today's kept conversations, newest first
│   …                                    │
├──────────────────────────────────────┤
│ (y) @name · Free                  ⚙️   │   identity row; ⚙️ → Settings
└──────────────────────────────────────┘
```

- **A panel from the reading side**, as today's `JourneyDrawer`: a scrim, `role="dialog"`, `aria-modal`, Escape to
  close, and focus inside it.
- **One layer at a time.** An item that opens a sheet **closes the menu first**, then opens the sheet. So a sheet is
  never stacked on the menu, and the browser's Back or Escape closes the one layer that is showing.
- **«My journey»** opens the journey's summaries, the part of `JourneyView` that lists them. «Conversations» stays in
  the menu itself, as now. Continuing one closes the menu and opens it on Today, exactly as today
  (`onContinue`).
- **The identity row** shows the first letter, `@name` and the plan, from data the shell already holds (`useMe`,
  `useSubscription`). It makes no read of its own.
- **The bottom row stays on screen**, the way ChatGPT's settings button does; the list above it scrolls.

## 5. Settings: one destination

One sheet, `SettingsSheet`, opened from the menu's ⚙️ **and** from Me's «All settings». Both open the same
component, so they cannot drift apart. In order:

1. theme, language, primary focus: today's controls and stores, unchanged;
2. admin readings: folded, drawn only when the service allows one, as today;
3. «More»: feedback, links, about, invite, folded as today;
4. **«Delete my Life data»**;
5. **«Log out»**, last.

## 6. When things are read (nothing before it is opened)

| Part | Reads | When |
|---|---|---|
| The menu's items | nothing | — |
| The menu's conversations | `GET /api/bff/life/conversations` | when the menu **opens**, as today |
| «My journey» list | `GET /api/bff/life/journey` | when it opens |
| Skills sheet | skills | when it opens (Me's summary reads skills as today) |
| Privacy sheet | consent, words settings, patterns settings | when it opens. Today these are read on every visit to Me; after this change, only on opening the sheet |
| Life Pro sheet | the subscription the shell already holds | none of its own |
| Settings | preferences (focus) | when it opens; admin readings only when that fold opens, as today |
| Me | identity, Becoming, skills, journey counts, budget | when Me is shown, as today |

The privacy reads moving off Me's first paint is a gain in privacy as well as speed: Me no longer fetches consent
state that nobody opened.

## 7. Deletion still refreshes what it changed

Today `MePrivacy`'s `onDeleted(cat)` refreshes Me in place. For JOURNEY it re-keys `Becoming`, «your words return»
and «patterns». For both categories it reloads the journey counts (`afterDeletion`, `MeView.tsx`).
- Once privacy lives in a sheet, that refresh must still reach Me.
- `NewApp` holds a `meVersion` counter, and the privacy sheet's `onDeleted` raises it.
- Me re-keys `Becoming` and reloads its counts from it. The words and patterns sections live in the same sheet and
  re-key from it too.
- A test pins this: turn JOURNEY off in the sheet, close it, and Me shows the new counts and the new Becoming
  without a reload.

## 8. RTL and LTR, and accessibility

- **The panel** comes from `inset-inline-start`. Its items are logical: the icon at the start, the chevron at the end,
  mirrored by `dir`. Names and `@handles` stay in `<bdi>`.
- **Every item and button is at least 44×44.** That covers ☰, ✕, ⚙️, each row and each conversation. Nothing
  scrolls sideways at 390 px, the Pi Browser width.
- **Each item is a `button`** with its visible name, and the menu is a `nav` inside the dialog.
  - ☰ has `aria-expanded`.
  - Focus moves into the menu on open and returns to ☰ on close.
  - Each sheet keeps `Sheet.tsx`'s focus rules: trapped while open, and returned on close.
- **The header's ☰ is the same control on all four tabs,** in the same place, so its position is learnable.
- **The coach card on Today loses its ☰.** The card keeps «Talk to your coach» and «Continue my last conversation».

## 9. Acceptance tests

**Unit and component:**
- Me renders identity, Becoming, the skills summary, the counts and the budget. It renders no privacy, words,
  patterns, Pro, settings, admin, «more», delete or log out.
- «All settings» and ⚙️ open the **same** `SettingsSheet`, compared by test id.
- The menu's items open their sheets, and the menu closes first, so only one dialog is in the DOM.
- Settings' order: delete then log out, last.
- **Lazy reads:** rendering Me and opening the menu makes **no** consent, words or patterns request. Opening the
  privacy sheet makes them.
- §7's refresh: turning JOURNEY off in the sheet updates Me's counts and Becoming.

**e2e (Chromium, Pi Browser width, Arabic and English):**
- ☰ is in the header on all four tabs and is not on the coach card.
- In Arabic the menu opens from the right; in English, from the left.
- 44×44 on every control in the menu and the sheets, and nothing scrolls sideways.
- Every part of today's Me is reachable in the place §3 gives it.
- The G5 privacy tests (`redesign-flows.spec.ts`) still pass, since their «Talk to your coach» entry is unchanged.
- Tests that find a Me part by its test id (`me-privacy`, `me-settings`, `me-more`, …) open the right sheet first.

**Not changed, and checked:**
- `page.tsx`, the old design, is untouched.
- The four tabs are unchanged.
- No new route and no change to any service.

## 10. The PR this leads to

One Tec-Life PR. It contains:
- `NewApp`: ☰ in the header, the menu's state, and `meVersion`;
- a `SideMenu` replacing `JourneyDrawer`'s use in the redesign. The old design keeps `JourneyDrawer`;
- `SettingsSheet`, `PrivacySheet` and `ProSheet`;
- the short `MeView`;
- `TodayView` without the card's ☰;
- the copy for the new labels, in the 12 languages;
- the tests in §9.

It changes no service and no data. Merge and deploy are the owner's word. The phone check afterwards is the owner's:
Arabic and English, Android Pi Browser, and iPhone if available.

## 11. Not in this design

- **Any change to what a consent covers or stores.**
- **The budget's place** (D-M1: it stays in Me).
- **A fifth tab, or a tab bar made of cards.**
- **The old design.**
