/**
 * The redesign switch, end to end (Phase 1 Foundation, owner 2026-11-28).
 *
 * The server for this run is started with the switch on for ONE name:
 *   JWT_SECRET=<test secret>  LIFE_REDESIGN_ENABLED=true  LIFE_REDESIGN_USERS=e2e_redesign
 * (.github/workflows/e2e.yml sets them; the suite skips when they are absent). Tokens are signed
 * here with the same test secret, so the server's real verification decides — nothing is mocked
 * on the decision path. The data routes are answered with empty data; this pins the SHELL.
 *
 * Rollback (switch off → everyone on the current design at the next request) is a config read,
 * proved in src/__tests__/design-flag.test.ts; a running server's env cannot be flipped from here.
 */
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { SignJWT } from 'jose';

const SECRET = process.env.JWT_SECRET;
const LISTED = 'e2e_redesign';
const configured = !!SECRET && process.env.LIFE_REDESIGN_ENABLED === 'true'
  && (process.env.LIFE_REDESIGN_USERS ?? '').split(',').includes(LISTED);
const PI_BROWSER_UA = 'Mozilla/5.0 (Linux; Android 13; SM-A515F Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 PiBrowser/2.4.0';

const sign = (name: string, secret = SECRET!) => new SignJWT({ sub: `id-${name}`, pi_username: name })
  .setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(secret));

async function signIn(context: BrowserContext, page: Page, name: string, token: string, locale?: string) {
  const user = { id: `id-${name}`, piUsername: name, username: name };
  await context.addCookies([
    { name: 'tec_access_token', value: token, domain: 'localhost', path: '/' },
    { name: 'tec_user', value: encodeURIComponent(JSON.stringify(user)), domain: 'localhost', path: '/' },
    { name: 'tec_csrf', value: 'e2e-csrf', domain: 'localhost', path: '/' },
  ]);
  if (locale) await context.addInitScript((l) => { try { localStorage.setItem('tec_locale', l); } catch { /* */ } }, locale);
  await page.route('**/api/auth/me**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: true, user }) }));
  // Each route answers the shape it really has (empty, but well-formed) — this suite pins the shell,
  // not how the parts cope with a malformed answer (that is e2e/no-crash.spec.ts, PR #128).
  await page.route('**/api/bff/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    // The admin readings answer a non-admin with 403, as the service does.
    if (p.startsWith('/api/bff/life/admin/')) return route.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"Forbidden"}' });
    return route.fulfill(ok(SHAPES[p] ?? {}));
  });
  await page.route('**/api/referral**', (r) => r.fulfill(ok({ code: 'E2E', url: 'http://localhost:3000/?ref=E2E', count: 0 })));
}

const ok = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
/** Opens a sheet from the side menu (docs/ME_DRAWER_DESIGN.md §4): ☰, then its item. The menu closes first. */
async function fromMenu(page: Page, item: 'journey' | 'skills' | 'privacy' | 'pro') {
  await page.getByTestId('menu-button').click();
  await page.getByTestId(`menu-item-${item}`).click();
  await expect(page.getByTestId(`${item}-sheet`)).toBeVisible();
  return page.getByTestId(`${item}-sheet`);
}
const SHAPES: Record<string, unknown> = {
  '/api/bff/life/goals': { goals: [] },
  // C1-advanced: in step with the empty goals above. A test that serves goals serves this read too.
  '/api/bff/life/goals/last-progress': { goals: [] },
  '/api/bff/life/skills': { skills: [] },
  '/api/bff/life/journey': { keeping: true, entries: [] },
  '/api/bff/life/conversations': { keeping: true, configured: true, conversations: [] },
  '/api/bff/subscription': { subscription: { plan: 'FREE', isActive: false, isExpired: false, daysRemaining: null } },
  '/api/bff/life/trajectory': { trajectory: { window_days: 7, entries: 0, active_days: 0, pi_logged: 0, pi_per_week: 0, first_entry_at: null, completed_in_window: 0, projectable: false, goals: [] } },
  '/api/bff/life/activity': [],
  '/api/bff/life/budget': { period: '2026-11', lines: [], unallocated: [], spent_total: '0', spent_status: null },
  '/api/bff/life/consent': { consent: [] },
  '/api/bff/life/future': { vision: null, areas: [] },
  '/api/bff/life/self': { statement: null },
  '/api/bff/life/preferences': { preferences: {} },
  '/api/bff/life/intent': { signals: [] },
  '/api/bff/life/words/settings': { granted: false, kinds: [], hidden: [] },
  '/api/bff/life/memory/answers': { keeping: true, answers: [] },
  '/api/bff/life/patterns/settings': { granted: false },
  '/api/bff/life/cashflow': { period: '2026-11', in: null, in_status: 503, out: { total: '0', lines: [] }, out_status: null, net: null },
};

test.describe('the redesign switch', () => {
  test.skip(!configured, 'server not started with the redesign switch for e2e_redesign');
  test.use({ viewport: { width: 390, height: 844 } });

  test('F3: two tabs opening the redesign at once send ONE r_seen — the day is reserved first (review of #163)', async ({ context, page }) => {
    const token = await sign(LISTED);
    await signIn(context, page, LISTED, token);
    const other = await context.newPage();
    await signIn(context, other, LISTED, token);
    const seen: string[] = [];
    for (const p of [page, other]) {
      p.on('request', (r) => { if (r.url().endsWith('/api/bff/life/session/count') && r.postData()?.includes('r_seen')) seen.push(r.url()); });
    }
    await Promise.all([page.goto('/app'), other.goto('/app')]);
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    await expect(other.locator('main[data-design="new"]')).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('life_r_seen_day'))).toBe(new Date().toISOString().slice(0, 10));
    await page.reload(); await expect(page.locator('main[data-design="new"]')).toBeVisible();
    await page.waitForTimeout(300);
    expect(seen).toHaveLength(1);
  });

  test('F3: a browser without Web Locks sends no r_seen at all — two tabs at once, no reservation can be exclusive (re-review of #163)', async ({ context, page }) => {
    await context.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'locks', { get: () => undefined, configurable: true }); });
    const token = await sign(LISTED);
    await signIn(context, page, LISTED, token);
    const other = await context.newPage();
    await signIn(context, other, LISTED, token);
    const seen: string[] = [];
    for (const p of [page, other]) {
      p.on('request', (r) => { if (r.url().endsWith('/api/bff/life/session/count') && r.postData()?.includes('r_seen')) seen.push(r.url()); });
    }
    await Promise.all([page.goto('/app'), other.goto('/app')]);
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    await expect(other.locator('main[data-design="new"]')).toBeVisible();
    expect(await page.evaluate(() => typeof navigator.locks)).toBe('undefined');
    await page.waitForTimeout(500);
    expect(seen).toHaveLength(0);
    expect(await page.evaluate(() => localStorage.getItem('life_r_seen_day'))).toBeNull();
  });

  test('F3: the redesign at its door (the session refused) sends no r_seen; once signed in it does (D-T1-1)', async ({ context, page }) => {
    // The layout gets a token that verifies, so it renders NewApp; the page itself is not signed in: no tec_user,
    // and /api/auth/me answers 401 — so NewApp shows SignInGate's door. The requests themselves are watched.
    await context.addCookies([{ name: 'tec_access_token', value: await sign(LISTED), domain: 'localhost', path: '/' }]);
    let signedIn = false;
    await page.route('**/api/auth/me**', (r) => signedIn
      ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: true, user: { id: `id-${LISTED}`, piUsername: LISTED, username: LISTED } }) })
      : r.fulfill({ status: 401, contentType: 'application/json', body: '{"authenticated":false}' }));
    await page.route('**/api/bff/**', (r) => r.fulfill(ok({})));
    const seen: string[] = [];
    page.on('request', (r) => { if (r.url().endsWith('/api/bff/life/session/count') && r.postData()?.includes('r_seen')) seen.push(r.url()); });
    await page.goto('/app');
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with Pi' })).toBeVisible();
    await page.waitForTimeout(500);
    expect(seen).toHaveLength(0);
    // Control: the same page, signed in → one count.
    signedIn = true;
    await page.reload();
    await expect(page.getByRole('navigation').last()).toBeVisible();
    await expect.poll(() => seen.length).toBe(1);
  });

  test('a listed name gets the new shell: four tabs that work', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    await page.goto('/app');
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    const nav = page.getByRole('navigation').last();
    for (const label of ['My goals', 'Lens', 'Me']) {
      await nav.getByRole('button', { name: label, exact: true }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(label);
      await expect(nav.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-current', 'page');
    }
    // Today's heading is the greeting; its first action is the coach.
    await nav.getByRole('button', { name: 'Today', exact: true }).click();
    await expect(nav.getByRole('button', { name: 'Today', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: /Talk to your coach/ })).toBeVisible();
  });

  test('anyone else gets the current design, unchanged', async ({ context, page }) => {
    await signIn(context, page, 'e2e_pioneer', await sign('e2e_pioneer'));
    await page.goto('/app');
    await expect(page.getByRole('button', { name: 'Settings', exact: true }).last()).toBeVisible();
    await expect(page.locator('main[data-design="new"]')).toHaveCount(0);
  });

  test('a token signed with another key is the current design, even for a listed name', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED, 'not-the-server-secret-at-all-xx'));
    await page.goto('/app');
    await expect(page.locator('main[data-design="new"]')).toHaveCount(0);
  });

  test('no URL parameter can turn it on', async ({ context, page }) => {
    await signIn(context, page, 'e2e_pioneer', await sign('e2e_pioneer'));
    await page.goto('/app?design=new&redesign=1&v2=1');
    await expect(page.locator('main[data-design="new"]')).toHaveCount(0);
  });

  test('Today: greeting, coach, step, closest goal — every control at least 44×44', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping: true, entries: [
      { id: 'e1', problem: 'My Pi is gone on arrival', understanding: 'u', step: 'Set 1π aside the day it arrives', step_outcome: null, created_at: new Date().toISOString(), days: [] },
    ] })));
    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals: [
      { id: 'g1', title: 'Save 10π for a phone', description: null, status: 'ACTIVE', target_date: null, target_amount: 10, progress: 4, created_at: '', updated_at: '' },
    ] })));
    await page.goto('/app');
    await expect(page.getByTestId('coach-hint')).toHaveText(/It remembers the conversations you kept/);
    await expect(page.getByText('Set 1π aside the day it arrives')).toBeVisible();
    await expect(page.getByText('Save 10π for a phone')).toBeVisible();
    const small = await page.locator('main button').evaluateAll((bs) => bs
      .map((b) => { const r = b.getBoundingClientRect(); return { n: (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 24), w: r.width, h: r.height }; })
      .filter((x) => x.w && x.h && Math.min(x.w, x.h) < 43.5).map((x) => `${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`));
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('Today in Arabic, Pi Browser width: one friction point — the stuck step first, «how do we know», 44×44, nothing sideways', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    const key = (n: number) => { const d = new Date(Date.now() - n * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping: true, entries: [
      { id: 'e1', problem: 'p', understanding: 'u', step: 'أمشي عشر دقايق بعد الغدا', step_outcome: null, created_at: new Date(Date.now() - 5 * 86_400_000).toISOString(),
        days: [{ day: key(2), answer: 'NOT_YET' }, { day: key(1), answer: 'NOT_YET' }, { day: key(0), answer: 'NOT_YET' }] },
    ] })));
    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals: [
      { id: 'g1', title: 'أتعلم البرمجة', description: null, status: 'ACTIVE', target_date: null, target_amount: null, progress: 0, created_at: new Date(Date.now() - 20 * 86_400_000).toISOString(), updated_at: new Date(Date.now() - 2 * 86_400_000).toISOString() },
    ] })));
    await page.route('**/api/bff/life/goals/last-progress', (r) => r.fulfill(ok({ goals: [{ goal_id: 'g1', last_step_at: null }] })));
    await page.goto('/app');
    const card = page.getByTestId('today-friction');
    await expect(card).toContainText('أين توقفت الرحلة؟');
    await expect(card).toContainText('خطوتك «ليس بعد» ٣ أيام متتالية.');
    await expect(page.getByTestId('today-friction')).toHaveCount(1);
    await page.getByTestId('today-friction-note-how').click();
    await expect(page.getByTestId('today-friction-note-records')).toContainText('يُراجَع عند أي إجابة جديدة على الخطوة.');
    const small = await card.locator('button').evaluateAll((bs) => bs
      .map((b) => { const r = b.getBoundingClientRect(); return { n: (b.textContent || '').trim().slice(0, 24), w: r.width, h: r.height }; })
      .filter((x) => x.w && x.h && x.h < 43.5).map((x) => `${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`));
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    // «Open My journey» lands on My journey itself: its dialog opens, showing the kept summary whose step is stuck
    // (owner review of #144 — the destination, not only that a handler ran).
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByTestId('today-friction-note-open-source').click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'رحلتي' })).toBeVisible();   // the same name as the button (owner, 29 Nov: «رحلتي»)
    await expect(drawer).toHaveAttribute('data-testid', 'journey-sheet');        // the summaries, in their own sheet (#170)
    await drawer.getByText('p', { exact: true }).click();                         // the kept summary the stuck step comes from
    await expect(drawer).toContainText('أمشي عشر دقايق بعد الغدا');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // My goals: the goal's one state.
    await page.getByRole('navigation').last().getByRole('button', { name: 'أهدافي', exact: true }).click();
    await expect(page.getByTestId('goal-priority-friction')).toContainText('لا توجد خطوات');
  });

  test('C1-advanced «لا تقدّم مسجّل» in Arabic, Pi Browser width: the day of the last step, «how do we know», My goals; a read out of step → no goal state at all — 44×44, nothing sideways (docs/C1_ADVANCED_DESIGN.md)', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    const at = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    const goals = [
      { id: 'g1', title: 'أدّخر ١٠٠π', description: '- [x] فتحت حساب', status: 'ACTIVE', target_date: null, target_amount: 100, progress: 30, created_at: at(60), updated_at: at(30) },
      { id: 'g2', title: 'أتعلم البرمجة', description: null, status: 'ACTIVE', target_date: null, target_amount: null, progress: 0, created_at: at(10), updated_at: at(2) },
    ];
    let inStep = true;
    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals })));
    await page.route('**/api/bff/life/goals/last-progress', (r) => r.fulfill(ok({ goals: inStep
      ? [{ goal_id: 'g1', last_step_at: at(20) }, { goal_id: 'g2', last_step_at: null }]
      : [{ goal_id: 'g1', last_step_at: at(20) }, { goal_id: 'g2', last_step_at: null }, { goal_id: 'g2', last_step_at: null }] })));
    await page.goto('/app');
    const card = page.getByTestId('today-friction');
    // The stopped goal comes before the younger goal's «no steps» (§4 precedence).
    await expect(page.getByTestId('today-friction-note')).toHaveAttribute('data-method', 'progress_stopped');
    await expect(card).toContainText('أدّخر ١٠٠π');
    await expect(card).toContainText('آخر تقدّم سُجّل في هذا الهدف كان يوم');
    await expect(card).toContainText('٢٠ يومًا');
    await page.getByTestId('today-friction-note-how').click();
    await expect(page.getByTestId('today-friction-note-source')).toContainText('آخر خطوة مسجّلة:');
    expect(await card.textContent()).not.toMatch(/[0-9]/);
    const small = await card.locator('button').evaluateAll((bs) => bs
      .map((b) => { const r = b.getBoundingClientRect(); return { n: (b.textContent || '').trim().slice(0, 24), w: r.width, h: r.height }; })
      .filter((x) => x.w && x.h && (x.h < 43.5 || x.w < 43.5)).map((x) => `${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`));
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    // «افتح أهدافي» lands on My goals, where the goal shows its one state with the date.
    await page.getByTestId('today-friction-note-open-source').click();
    await expect(page.getByTestId('goal-priority-friction')).toContainText('لا تقدّم مسجّل منذ');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    // A read out of step (a duplicate row): no state on ANY goal — not the stopped one, not g2's «no steps».
    inStep = false;
    // Listening starts BEFORE the reload: a listener added after the tab click missed a response that had already
    // landed and then waited out the test's 30 s (the intermittent C1-advanced failure, 11 Dec 2026).
    const outOfStepRead = page.waitForResponse('**/api/bff/life/goals/last-progress');
    await page.reload();
    await page.getByRole('navigation').last().getByRole('button', { name: 'أهدافي', exact: true }).click();
    await expect(page.getByText('أتعلم البرمجة')).toBeVisible();
    await outOfStepRead;
    await expect(page.getByTestId('goal-priority-friction')).toHaveCount(0);
    await expect(page.getByTestId('goal-row-friction-g2')).toHaveCount(0);
  });

  test('My goals: the closest goal large, the others one line, the sheet — every control at least 44×44', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals: [
      { id: 'a', title: 'Save 10π for a phone', description: '- [x] open a note\n- [ ] 1π every Friday', status: 'ACTIVE', target_date: null, target_amount: 10, progress: 8, area: 'MONEY', created_at: '', updated_at: '' },
      { id: 'b', title: 'Walk after dinner', description: null, status: 'ACTIVE', target_date: null, target_amount: null, progress: 0, area: 'HEALTH', created_at: '', updated_at: '' },
    ] })));
    await page.route('**/api/bff/life/future', (r) => r.fulfill(ok({ vision: 'A calm life', areas: [{ area: 'MONEY', note: null }, { area: 'HEALTH', note: null }] })));
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'My goals', exact: true }).click();
    await expect(page.getByTestId('goal-priority')).toContainText('Save 10π for a phone');
    await expect(page.getByTestId('goal-row-b')).toBeVisible();
    // The new screen's own controls. The parts it reuses unchanged (the vision editor, Pace,
    // the Pro insights) are marked `data-reused` and measured by #127's touch-target suite.
    const undersized = () => page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('main button, main a[href], main input, main select, main textarea, [data-testid="goal-sheet"] :is(button, a[href], input, select, textarea)')) {
        if (el.closest('[data-reused]') || el.closest('nav')) continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        if (el.matches('input[type="checkbox"]')) { const l = el.closest('label')?.getBoundingClientRect(); if (l && l.height >= 43.5) continue; }
        if (Math.min(r.width, r.height) < 43.5) out.push(`${el.tagName} «${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 20)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
        if (el.matches('input:not([type="checkbox"]), select, textarea') && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`${el.tagName} font ${getComputedStyle(el).fontSize}`);
      }
      return out;
    });
    expect(await undersized()).toEqual([]);
    await page.getByTestId('goal-row-b').click();
    await expect(page.getByTestId('goal-sheet')).toBeVisible();
    expect(await undersized()).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('My goals: the vision is two lines at most, and nothing hides under the tab bar (Pi Browser on Android)', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `g${i}`, title: `Goal number ${i + 1}`, description: null, status: i > 6 ? 'DONE' : 'ACTIVE', target_date: null, target_amount: i === 0 ? 10 : null, progress: i === 0 ? 3 : 0, area: i % 2 ? 'HEALTH' : 'MONEY', created_at: '', updated_at: `2026-11-${10 + i}` }));
    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals: many })));
    await page.route('**/api/bff/life/future', (r) => r.fulfill(ok({
      vision: 'A calm life with money set aside every month, good health that lets me play with my children, time for my family every evening, and work I am proud of.',
      areas: [{ area: 'MONEY', note: null }, { area: 'HEALTH', note: null }],
    })));
    await page.goto('/app');
    // Pi Browser on Android reports no inset; lib/safe-bottom.ts then reserves Android's 48px.
    await page.addStyleTag({ content: ':root{--tec-safe-bottom-fallback:48px}' });
    await page.getByRole('navigation').last().getByRole('button', { name: 'My goals', exact: true }).click();
    const vision = page.getByTestId('vision-text');
    await expect(vision).toBeVisible();
    const lines = await vision.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(lines).toBeLessThanOrEqual(2);
    // The closest goal now starts in the first screen, not below a tall card.
    const top = await page.getByTestId('goal-priority').evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeLessThan(400);
    // At the end of the scroll, the last thing on the page sits above the tab bar.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const { lastBottom, navTop, navGap } = await page.evaluate(() => {
      const nav = document.querySelector('nav')!.getBoundingClientRect();
      // The page's content — not the tab bar's own buttons (the bar sits inside <main>).
      const items = [...document.querySelectorAll<HTMLElement>('main button, main a[href], main [data-reused]')]
        .filter((el) => !el.closest('nav'))
        .map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0);
      return { lastBottom: Math.max(...items.map((r) => r.bottom)), navTop: nav.top, navGap: window.innerHeight - nav.bottom };
    });
    expect(lastBottom).toBeLessThanOrEqual(navTop);
    expect(navGap).toBeGreaterThanOrEqual(48 + 12 - 1); // the bar stays above Android's own buttons
    // The add button, scrolled to just above the bar, is not covered by it.
    await page.getByTestId('goal-new').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const covered = await page.getByTestId('goal-new').evaluate((el) => {
      const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(hit && (hit === el || el.contains(hit)));
    });
    expect(covered).toBe(false);
  });

  test('Me and the privacy sheet: identity, skills, journey; privacy in three groups — every new control at least 44×44', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    await page.route('**/api/bff/life/skills', (r) => r.fulfill(ok({ skills: [{ id: 's1', name: 'Graphic design', level: 'PRACTISING', source: 'SELF_DECLARED', created_at: '', updated_at: '' }] })));
    await page.route('**/api/bff/life/consent', (r) => r.fulfill(ok({ consent: [
      { category: 'GOALS', granted: true }, { category: 'BUDGET', granted: false }, { category: 'CHECKIN', granted: true },
      { category: 'JOURNEY', granted: true }, { category: 'CONVERSATIONS', granted: true },
    ] })));
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'Me', exact: true }).click();
    await expect(page.getByTestId('me-skills')).toContainText('Graphic design');
    await expect(page.getByTestId('me-privacy')).toHaveCount(0);                  // moved to the menu (#170)
    await fromMenu(page, 'privacy');
    await expect(page.getByTestId('me-privacy')).toContainText('What Life keeps');
    await expect(page.getByTestId('me-privacy')).toContainText('What TEC AI in the Hub may read');
    // Turning the journey off asks first.
    await page.getByRole('switch', { name: 'Keep my journey summaries' }).click();
    await expect(page.getByTestId('confirm-off-JOURNEY')).toBeVisible();
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('main :is(button, a[href], input, select, textarea, summary)')) {
        if (el.closest('[data-reused]') || el.closest('nav')) continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        if (Math.min(r.width, r.height) < 43.5) out.push(`${el.tagName} «${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
        if (el.matches('input, select, textarea') && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`${el.tagName} font ${getComputedStyle(el).fontSize}`);
      }
      return out;
    });
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('My mirror: Life’s own numbers, the evidence rule, each part on its own — 44×44, nothing sideways', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
    const key = (n: number) => { const d = day(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const entry = (n: number, extra: object = {}) => ({ id: `e${n}`, problem: `مشكلة ${n}`, understanding: 'u', step: null, step_outcome: null, created_at: day(n).toISOString(), ...extra });
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping: true, entries: [
      entry(1, { step: 'ادّخر ٢π', helped: 'خطوة صغيرة يوم وصول الراتب', days: [{ day: key(1), answer: 'DONE' }, { day: key(3), answer: 'PARTLY' }] }),
      entry(8), entry(15), entry(20),
    ] })));
    // The progress read fails: only its own card says so, with a retry.
    await page.route('**/api/bff/life/trajectory**', (r) => r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"down"}' }));
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'عدسة', exact: true }).click();
    await expect(page.getByTestId('mirror-progress').getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('stat-summaries')).toContainText('١');
    await expect(page.getByTestId('stat-step-days')).toContainText('١');
    // A week holds 3 records on 2 days: not enough — the screen says so, with where they stand.
    await expect(page.getByTestId('mirror-not-enough')).toBeVisible();
    await page.getByRole('button', { name: '٣ أشهر' }).click();
    await expect(page.getByTestId('stat-summaries')).toContainText('٤');
    await expect(page.getByTestId('stat-step-days')).toContainText('—');
    // 6 records on 6 days over 20 days: the person's own words, with the records behind them.
    await expect(page.getByTestId('mirror-own')).toContainText('خطوة صغيرة يوم وصول الراتب');
    await expect(page.getByTestId('mirror-step')).toContainText('ادّخر ٢π');
    const small = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('main :is(button, a[href], summary)')) {
        if (el.closest('nav')) continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        if (Math.min(r.width, r.height) < 43.5) out.push(`${el.tagName} «${(el.textContent || '').trim().slice(0, 24)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return out;
    });
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('My goals in Arabic, Pi Browser width: π in Arabic digits, «1,000» refused beside the field, the sheet keeps focus', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals: [
      { id: 'a', title: 'ادّخار ١٠π لهاتف', description: null, status: 'ACTIVE', target_date: null, target_amount: 10, progress: 2, area: 'MONEY', created_at: '', updated_at: '' },
    ] })));
    const sent: string[] = [];
    await page.route('**/api/bff/life/goals/a/progress', (r) => { sent.push(r.request().postData() ?? ''); return r.fulfill(ok({ goal: {} })); });
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'أهدافي', exact: true }).click();
    const card = page.getByTestId('goal-priority');
    const field = card.getByRole('textbox');
    await field.fill('1,000');
    const log = card.getByRole('button', { name: 'تسجيل', exact: true });
    await log.click();
    await expect(card.getByRole('alert')).toHaveText('اكتبه بدون فاصلة الآلاف، والكسر بالعلامة العشرية: مثل ١٠٠٠ أو ٢٫٥.');
    expect(sent).toEqual([]);
    await field.fill('٢٫٥');
    await log.click();
    await expect.poll(() => sent).toEqual(['{"delta":2.5}']);
    // The sheet: focus goes in, Tab stays in, closing returns it to the opener.
    const edit = card.getByRole('button', { name: 'تعديل' });
    await edit.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(await edit.evaluate((b) => b === document.activeElement)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('Me in Arabic, Pi Browser width: turning the journey off removes what it kept from the screen; a count that cannot be read is never 0', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    let keeping = true;
    const entry = (i: number) => ({ id: `e${i}`, problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: new Date().toISOString() });
    await page.route('**/api/bff/life/consent', (r) => {
      if (r.request().method() === 'PUT') keeping = !(JSON.parse(r.request().postData() ?? '{}').consent?.JOURNEY === false) && keeping;
      return r.fulfill(ok({ consent: [{ category: 'JOURNEY', granted: keeping }, { category: 'CONVERSATIONS', granted: true }] }));
    });
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping, entries: keeping ? [entry(1), entry(2), entry(3)] : [] })));
    await page.route('**/api/bff/life/self', (r) => r.fulfill(ok({ keeping, statement: keeping ? 'شخص يخطط قبل أن ينفق' : null })));
    let convsDown = true;
    await page.route('**/api/bff/life/conversations', (r) => convsDown
      ? r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"down"}' })
      : r.fulfill(ok({ keeping: true, configured: true, conversations: [] })));
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'أنا', exact: true }).click();
    // A count that cannot be read says so, with a retry — never «0».
    const failed = page.getByTestId('journey-counts-failed');
    await expect(failed).toBeVisible();
    await expect(page.getByTestId('me-journey')).not.toContainText('٠ ملخصات');
    await expect(page.getByTestId('me-journey')).not.toContainText('لا ملخصات');
    convsDown = false;
    await failed.getByRole('button').click();
    await expect(page.getByTestId('journey-counts')).toHaveText('٣ ملخصات · لا محادثات');
    await expect(page.getByText('شخص يخطط قبل أن ينفق')).toBeVisible();
    // Off, confirmed in the privacy sheet: Me reads again and no longer shows what was deleted.
    await fromMenu(page, 'privacy');
    await page.getByRole('switch', { name: 'احتفظ بملخصات رحلتي' }).click();
    const box = page.getByTestId('confirm-off-JOURNEY');
    await expect(box).toHaveAttribute('data-phase', 'ready');
    await box.getByRole('button', { name: 'احذف وأوقف' }).click();
    await expect(box).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('journey-counts')).toHaveText('لا ملخصات · لا محادثات');
    await expect(page.getByText('شخص يخطط قبل أن ينفق')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('B2 «كلامك يرجع لك» in Arabic, Pi Browser width: off until turned on, no kind pre-checked; the sentence verbatim under a stuck step; hidden → gone with no substitute; «أرجِعها كلها» brings it back; off → nothing (docs/B2_WORDS_RETURN_DESIGN.md)', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    // The server's state, kept by the route handlers exactly as tec-life-service keeps it.
    const state = { granted: false, kinds: [] as string[], hidden: [] as { entry_id: string; kind: string; local_day: string; created_at: string }[] };
    const HELPED = '  مشيت بعد الغدا  ', WORDS = 'أقدر أعمل حاجة واحدة';
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping: true, entries: [
      { id: 'e1', problem: 'p', understanding: 'u', step: 'أشرب كوباية مية', step_outcome: null, created_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        days: [{ day: today, answer: 'NOT_YET' }], helped: HELPED, tried: null, triggers: 'القهوة', reason: null, practice: null, words: WORDS },
    ] })));
    const bodies: { url: string; body: Record<string, unknown> }[] = [];
    await page.route('**/api/bff/life/consent', (r) => {
      if (r.request().method() === 'PUT') {
        const on = JSON.parse(r.request().postData() ?? '{}').consent?.WORDS_RETURN;
        if (on === true) state.granted = true;
        if (on === false) Object.assign(state, { granted: false, kinds: [], hidden: [] });   // withdrawal deletes choices + marks
      }
      return r.fulfill(ok({ consent: [] }));
    });
    await page.route('**/api/bff/life/words/settings', (r) => {
      if (r.request().method() === 'PUT') state.kinds = JSON.parse(r.request().postData() ?? '{}').kinds;
      return r.fulfill(ok(state.granted ? state : { granted: false, kinds: [], hidden: [] }));
    });
    await page.route('**/api/bff/life/words/hidden', (r) => {
      const b = JSON.parse(r.request().postData() ?? '{}'); bodies.push({ url: 'hidden', body: b });
      state.hidden.push({ ...b, created_at: new Date().toISOString() });
      return r.fulfill(ok({ hidden: true }));
    });
    await page.route('**/api/bff/life/words/reset', (r) => {
      bodies.push({ url: 'reset', body: JSON.parse(r.request().postData() ?? '{}') });
      const n = state.hidden.filter((h) => state.kinds.includes(h.kind)).length;
      state.hidden = state.hidden.filter((h) => !state.kinds.includes(h.kind));
      return r.fulfill(ok({ hidden: n, no_longer_useful: 0 }));
    });
    const nav = () => page.getByRole('navigation').last();
    await page.goto('/app');
    await expect(page.getByTestId('today-step')).toBeVisible();
    await expect(page.getByTestId('today-words')).toHaveCount(0);                  // off: nothing

    // The privacy sheet: its own section; off until turned on; none of the six pre-checked.
    await fromMenu(page, 'privacy');
    const sec = page.getByTestId('me-words');
    await expect(sec).toContainText('كلامك يرجع لك');
    await expect(page.getByTestId('me-privacy')).not.toContainText('كلامك يرجع لك');   // not under «what TEC AI may read»
    await sec.getByRole('switch').click();
    await expect(sec.getByTestId('words-kind-HELPED')).toBeVisible();
    for (const k of ['HELPED', 'TRIED', 'TRIGGERS', 'REASON', 'PRACTICE', 'WORDS']) await expect(sec.getByTestId(`words-kind-${k}`)).not.toBeChecked();
    await sec.getByTestId('words-kind-HELPED').click();          // the box changes only once the server kept it
    await expect(sec.getByTestId('words-kind-HELPED')).toBeChecked();
    await sec.getByTestId('words-kind-WORDS').click();
    await expect(sec.getByTestId('words-kind-WORDS')).toBeChecked();
    const smallMe = await sec.locator('button, label').evaluateAll((bs) => bs
      .map((b) => { const r = b.getBoundingClientRect(); return { n: (b.textContent || '').trim().slice(0, 24), w: r.width, h: r.height }; })
      .filter((x) => x.w && x.h && x.h < 43.5).map((x) => `${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`));
    expect(smallMe).toEqual([]);
    await page.keyboard.press('Escape');

    // Today: one of the two chosen sentences, verbatim.
    await nav().getByRole('button', { name: 'اليوم', exact: true }).click();
    const card = page.getByTestId('today-words');
    await expect(card).toBeVisible();
    const text = await page.getByTestId('today-words-text').textContent();
    expect([HELPED, WORDS]).toContain(text);
    const smallToday = await card.locator('button').evaluateAll((bs) => bs
      .map((b) => { const r = b.getBoundingClientRect(); return { n: (b.textContent || '').trim().slice(0, 24), w: r.width, h: r.height }; })
      .filter((x) => x.w && x.h && x.h < 43.5).map((x) => `${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`));
    expect(smallToday).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

    // Hide it: gone, the day the phone sent is today's, and the OTHER chosen sentence does not take its place.
    await page.getByTestId('today-words-hide').click();
    await expect(page.getByTestId('today-words')).toHaveCount(0);
    expect(bodies.find((b) => b.url === 'hidden')!.body).toMatchObject({ entry_id: 'e1', local_day: today });
    await page.reload();
    await expect(page.getByTestId('today-step')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('today-words')).toHaveCount(0);

    // The privacy sheet: a count (never the sentence); «أرجِعها كلها» asks first, then the sentence can come back.
    await fromMenu(page, 'privacy');
    const hidden = page.getByTestId('words-hidden');
    await expect(hidden).toContainText('١');
    await expect(hidden).not.toContainText(text!.trim());
    await hidden.getByRole('button', { name: 'أرجِعها كلها' }).click();
    await page.getByTestId('words-confirm-reset').getByRole('button', { name: 'أرجِعها' }).click();
    await expect(page.getByTestId('words-hidden')).toHaveCount(0);
    expect(bodies.find((b) => b.url === 'reset')!.body).toEqual({});                // no kinds from the screen
    await page.keyboard.press('Escape');
    await nav().getByRole('button', { name: 'اليوم', exact: true }).click();
    await expect(page.getByTestId('today-words-text')).toHaveText(text!);

    // Off: asks once; then nothing on Today.
    await fromMenu(page, 'privacy');
    await page.getByTestId('me-words').getByRole('switch').click();
    await page.getByTestId('words-confirm-off').getByRole('button', { name: 'أغلقها' }).click();
    await expect(page.getByTestId('me-words').getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Escape');
    await nav().getByRole('button', { name: 'اليوم', exact: true }).click();
    await expect(page.getByTestId('today-step')).toBeVisible();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('today-words')).toHaveCount(0);
  });

  test('Arabic: right to left, Arabic tabs', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    await page.goto('/app');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const nav = page.getByRole('navigation').last();
    for (const label of ['اليوم', 'أهدافي', 'عدسة', 'أنا']) await expect(nav.getByRole('button', { name: label, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /تحدّث مع مدربك/ })).toBeVisible();
    await nav.getByRole('button', { name: 'عدسة', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('عدسة');
  });

  test('English: left to right', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'en');
    await page.goto('/app');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });

  test('Arabic, Pi Browser width: «spent with no cap» keeps each amount beside its own app; Pace and the insights in Arabic digits', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    const spent: [string, string][] = [['ecommerce', '65'], ['life', '10'], ['other', '10'], ['system', '10'], ['zone', '10'], ['assets', '4'], ['alert', '10'], ['connection', '12']];
    await page.route('**/api/bff/life/budget', (r) => r.fulfill(ok({ period: '2026-11', lines: [], spent_total: '131', spent_status: null,
      unallocated: spent.map(([source, spent_pi]) => ({ source, spent_pi })) })));
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'أنا', exact: true }).click();
    const line = page.getByTestId('budget-unallocated');
    await expect(line).toBeVisible();
    for (const [source] of spent) {
      const chip = page.getByTestId(`budget-unallocated-${source}`);
      // One chip, one line: the name and its amount are drawn together, never split across the line.
      const box = (await chip.boundingBox())!;
      expect(box.height).toBeLessThan(40);
      const [name, amount] = await chip.locator('bdi').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
      // Inside the chip the name and the amount stand side by side, on the same row.
      expect(Math.abs(name!.top - amount!.top)).toBeLessThan(4);
      expect(name!.left).toBeGreaterThanOrEqual(box.x - 1);
      expect(amount!.right).toBeLessThanOrEqual(box.x + box.width + 1);
    }
    await expect(page.getByTestId('budget-unallocated-ecommerce')).toHaveText('Ecommerce ٦٥π');
    await expect(page.getByTestId('budget-unallocated-connection')).toHaveText('Connection ١٢π');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals: [
      { id: 'a', title: 'ادّخار ١٠π لهاتف', description: null, status: 'ACTIVE', target_date: null, target_amount: 128, progress: 108, area: 'MONEY', created_at: '', updated_at: '' },
    ] })));
    await page.route('**/api/bff/life/trajectory**', (r) => r.fulfill(ok({ trajectory: { window_days: 30, entries: 5, active_days: 4, pi_logged: 20, pi_per_week: 4.5, first_entry_at: null, completed_in_window: 1, projectable: true,
      goals: [{ id: 'a', title: 'ادّخار ١٠π لهاتف', eta_days: 31 }] } })));
    await page.route('**/api/bff/life/goals/insights', (r) => r.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ pro: true, insights: { total: 2, byStatus: { ARCHIVED: 0 }, completionRate: 67, trackers: 2, reached: 1, funding: { targetSum: 128, progressSum: 108, pct: 84 } } }) }));
    await page.getByRole('navigation').last().getByRole('button', { name: 'أهدافي', exact: true }).click();
    const pace = page.locator('[data-reused="pace"]');
    const insights = page.locator('[data-reused="insights"]');
    await expect(pace).toContainText('٤٫٥');
    await expect(insights).toContainText('١٠٨ / ١٢٨ · ٨٤%');
    expect(await pace.textContent()).not.toMatch(/[0-9]/);
    expect(await insights.textContent()).not.toMatch(/[0-9]/);
  });
  test('My mirror › Month in Arabic, Pi Browser width: the cash flow — the net in words, a side not read is said, each app beside its amount, 44×44', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    let answer: unknown = { period: '2026-11',
      in: { total: '25.5', lines: [{ label: 'commerce', amount_pi: '20', at: null }, { label: 'assets', amount_pi: '5.5', at: null }] }, in_status: null,
      out: { total: '72', lines: [{ label: 'ecommerce', amount_pi: '65', at: null }, { label: 'life', amount_pi: '7', at: null }] }, out_status: null, net: '-46.5' };
    let reads = 0;
    await page.route('**/api/bff/life/cashflow**', (r) => { reads += 1; return r.fulfill(ok(answer)); });
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'عدسة', exact: true }).click();
    await expect(page.getByTestId('mirror-money')).toHaveCount(0);           // Week: not shown
    expect(reads).toBe(0);
    await page.getByRole('button', { name: 'شهر', exact: true }).click();
    await expect(page.getByTestId('money-net')).toHaveText('الخارج أكثر من الداخل بـ ٤٦٫٥π');
    await expect(page.getByTestId('money-in-value')).toHaveText('٢٥٫٥π');
    // The fold says it opens (owner, 29 Nov): an arrow, ⌄ closed and ⌃ open, visible beside the label.
    await expect(page.getByTestId('arrow-money-by-app')).toBeVisible();
    await expect(page.getByTestId('arrow-money-by-app')).toHaveText('⌄');
    await page.getByTestId('money-by-app').locator('summary').click();
    await expect(page.getByTestId('arrow-money-by-app')).toHaveText('⌃');
    for (const id of ['money-out-apps-ecommerce', 'money-out-apps-life', 'money-in-apps-commerce', 'money-in-apps-assets']) {
      const chip = page.getByTestId(id);
      const box = (await chip.boundingBox())!;
      expect(box.height).toBeLessThan(40);
      const [name, amount] = await chip.locator('bdi').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
      expect(Math.abs(name!.top - amount!.top)).toBeLessThan(4);
    }
    await expect(page.getByTestId('money-out-apps-ecommerce')).toHaveText('Ecommerce ٦٥π');
    expect(await page.getByTestId('mirror-money').textContent()).not.toMatch(/[0-9]/);

    // One side unread: said, no net, a retry that reads again.
    answer = { ...(answer as object), out: null, out_status: 502 };
    await page.getByRole('button', { name: 'أسبوع', exact: true }).click();
    await page.getByRole('button', { name: 'شهر', exact: true }).click();
    await expect(page.getByTestId('money-out-value')).toHaveText('تعذّرت قراءة هذا الجانب');
    await expect(page.getByTestId('money-net')).toHaveText('لا صافي ما دام أحد الجانبين غير مقروء.');
    const before = reads;
    await page.getByTestId('money-retry').click();
    await expect.poll(() => reads).toBeGreaterThan(before);

    const small = await page.locator('[data-testid="mirror-money"] button, [data-testid="mirror-money"] summary').evaluateAll((bs) => bs
      .map((b) => { const r = b.getBoundingClientRect(); return { n: (b.textContent || '').trim().slice(0, 24), w: r.width, h: r.height }; })
      .filter((x) => x.w && x.h && x.h < 43.5).map((x) => `${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`));
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
  test('Life Memory: a summary deleted from My journey is gone from My mirror on return; with keeping off, goals and self are never read (owner review of #143)', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    let entries: Record<string, unknown>[] = [
      { id: 'e1', problem: 'Phone at night', understanding: 'u', step: null, step_outcome: null, created_at: new Date(Date.now() - 3 * 86_400_000).toISOString(), helped: 'A walk right after lunch' },
    ];
    let keeping = true;
    const reads: string[] = [];
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping, entries })));
    await page.route('**/api/bff/life/journey/e1', (r) => {
      if (r.request().method() === 'DELETE') { entries = entries.filter((e) => e.id !== 'e1'); return r.fulfill(ok({ removed: true })); }
      return r.fulfill(ok({}));
    });
    await page.route('**/api/bff/life/goals', (r) => { reads.push('goals'); return r.fulfill(ok({ goals: [] })); });
    await page.route('**/api/bff/life/self', (r) => { reads.push('self'); return r.fulfill(ok({ keeping, statement: null, updated_at: null })); });
    await page.goto('/app');
    const nav = page.getByRole('navigation').last();
    await nav.getByRole('button', { name: 'Lens', exact: true }).click();
    await expect(page.getByTestId('memory-item-helped')).toContainText('A walk right after lunch');

    // Delete it from My journey (Me › Open my journey), the way a person does.
    await nav.getByRole('button', { name: 'Me', exact: true }).click();
    await page.getByRole('button', { name: 'Open my journey' }).click();
    const drawer = page.getByRole('dialog');
    await drawer.getByText('Phone at night').click();
    await drawer.getByRole('button', { name: 'Delete', exact: true }).click();
    await drawer.getByRole('button', { name: 'Tap again to delete' }).click();
    await expect(drawer.getByText('Phone at night')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await nav.getByRole('button', { name: 'Lens', exact: true }).click();
    await expect(page.getByTestId('mirror-memory')).toBeVisible();
    await expect(page.getByTestId('memory-item-helped')).toHaveCount(0);
    await expect(page.getByTestId('mirror-memory')).not.toContainText('A walk right after lunch');

    // Keeping off: the memory says so, and the goals and «I'm becoming…» are not requested at all.
    keeping = false;
    await nav.getByRole('button', { name: 'Me', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Open my journey' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    reads.length = 0;                                   // count only what My mirror requests
    await nav.getByRole('button', { name: 'Lens', exact: true }).click();
    await expect(page.getByTestId('memory-off')).toBeVisible();
    expect(reads).toEqual([]);
  });

  test('C2 «أنماط في أيامك» in Arabic, Pi Browser width: the comparison as counts, «كيف عرفنا هذا؟», not enough with no number, nothing when off; the switch in Me — 44×44, nothing sideways (docs/C2_PATTERNS_DESIGN.md)', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    const key = (n: number) => { const d = new Date(Date.now() - n * 86_400_000); return d.toISOString().slice(0, 10); };
    const full = {
      complete: true, window_start: key(59), window_end: key(0),
      summaries: [30, 27, 24, 21, 18].map((n) => ({ id: `s${n}`, kept_day: key(n), created_at: null })),
      answered: [
        ...[29, 26, 23, 20, 17].map((n, i) => ({ entry_id: 'e1', day: key(n), answer: i < 4 ? 'DONE' : 'PARTLY' })),
        ...[10, 9, 8, 7, 6].map((n, i) => ({ entry_id: 'e1', day: key(n), answer: i < 2 ? 'DONE' : 'NOT_YET' })),
      ],
    };
    let days: { status: number; body: unknown } = { status: 200, body: { success: true, data: full } };
    await page.route('**/api/bff/life/patterns/days', (r) => r.fulfill({ status: days.status, contentType: 'application/json', body: JSON.stringify(days.body) }));
    let granted = false; const puts: string[] = [];
    await page.route('**/api/bff/life/patterns/settings', (r) => r.fulfill(ok({ granted })));
    await page.route('**/api/bff/life/consent', (r) => {
      if (r.request().method() === 'PUT') { puts.push(r.request().postData() ?? ''); granted = JSON.parse(r.request().postData() ?? '{}').consent?.DISCOVERIES === true; }
      return r.fulfill(ok({ consent: [{ category: 'JOURNEY', granted: true }] }));
    });
    const tab = (name: string) => page.getByRole('navigation').last().getByRole('button', { name, exact: true }).click();
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

    // Preliminary: the two counts, in Arabic digits, labelled «ملاحظة أولية», with the caution.
    await page.goto('/app');
    await tab('عدسة');
    const card = page.getByTestId('mirror-patterns');
    await expect(card).toHaveAttribute('data-state', 'preliminary');
    await expect(page.getByTestId('patterns-preliminary')).toHaveText('ملاحظة أولية');
    await expect(page.getByTestId('patterns-after')).toHaveText('الأيام التي تلي حفظ خلاصة مباشرة: ٥. عملت خطوتك في ٤ منها.');
    await expect(page.getByTestId('patterns-other')).toHaveText('باقي أيامك: ٥. عملت خطوتك في ٢ منها.');
    await expect(page.getByTestId('patterns-caution')).toContainText('لا تقول إن الحديث هو السبب');
    expect(await card.textContent()).not.toMatch(/[0-9%]/);
    await page.getByTestId('patterns-how').locator('summary').click();
    await expect(page.getByTestId('patterns-records')).toContainText('القاعدة:');
    expect(await page.getByTestId('patterns-days-after').locator('li').count()).toBe(5);
    const fold = await page.getByTestId('patterns-how').locator('summary').boundingBox();
    expect(fold!.height).toBeGreaterThanOrEqual(43.5);
    expect(await sideways()).toBe(true);

    // Not enough: one quiet line, no number.
    days = { status: 200, body: { success: true, data: { ...full, summaries: [] } } };
    await page.reload(); await tab('عدسة');
    await expect(page.getByTestId('mirror-patterns')).toHaveAttribute('data-state', 'not_enough');
    expect(await page.getByTestId('mirror-patterns').textContent()).not.toMatch(/[0-9٠-٩]/);

    // Off, and an unknown refusal: nothing at all.
    for (const body of [{ code: 'DISCOVERIES_OFF' }, { code: 'JOURNEY_OFF' }, { message: 'Forbidden' }]) {
      days = { status: 403, body };
      await page.reload(); await tab('عدسة');
      await expect(page.getByTestId('mirror-memory')).toBeVisible();
      await page.waitForTimeout(300);
      await expect(page.getByTestId('mirror-patterns')).toHaveCount(0);
    }

    // The privacy sheet: the switch, off until turned on; it writes the consent (DISCOVERIES only), 44×44.
    await fromMenu(page, 'privacy');
    const section = page.getByTestId('me-patterns');
    await expect(section).toContainText('أنماط في أيامك');
    const sw = section.getByRole('switch', { name: 'أنماط في أيامك' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    const box = await sw.boundingBox();
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(43.5);
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(puts.map((b) => JSON.parse(b))).toEqual([{ consent: { DISCOVERIES: true } }]);
    expect(await sideways()).toBe(true);
  });

  test('My mirror in Arabic, Pi Browser width: Life Memory — newest first, obstacles collapsed, the filter, 44×44, nothing sideways', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED), 'ar');
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping: true, entries: [
      { id: 'e1', problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: day(3), helped: 'أمشي بعد الغدا مباشرة', triggers: 'لما أكون زهقان بليل' },
      { id: 'e2', problem: 'p', understanding: 'u', step: 'x', step_outcome: 'PARTLY', created_at: day(1), measure_kind: 'NUMBER', measure_label: 'السجاير في اليوم',
        measure_period: 'DAY', baseline_value: 15, baseline_at: day(6), followup_value: 9, followup_at: day(1), followup_status: 'MEASURED' },
    ] })));
    await page.route('**/api/bff/life/goals', (r) => r.fulfill(ok({ goals: [{ id: 'g1', title: 'أقلّل السجاير', description: null, status: 'ACTIVE', target_date: null, target_amount: null, progress: 0, created_at: day(9), updated_at: day(9) }] })));
    await page.route('**/api/bff/life/self', (r) => r.fulfill(ok({ keeping: true, statement: 'أنا بقيت شخص بيتحكم في وقته', updated_at: day(5) })));
    await page.goto('/app');
    await page.getByRole('navigation').last().getByRole('button', { name: 'عدسة', exact: true }).click();
    const memory = page.getByTestId('mirror-memory');
    await expect(memory.getByRole('heading', { name: 'ذاكرة رحلتك' })).toBeVisible();
    // The items come from three reads (journey, goals, self) and the heading shows before they land: wait for all
    // five, then read their order once (reading at once was the intermittent failure, 11 Dec 2026).
    await expect(memory.locator('[data-testid^="memory-item-"]')).toHaveCount(5);
    const kinds = await memory.locator('[data-testid^="memory-item-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(kinds).toEqual(['memory-item-measure', 'memory-item-helped', 'memory-item-obstacle', 'memory-item-becoming', 'memory-item-goal_started']);
    await expect(page.getByTestId('memory-measure')).toContainText('١٥');
    const obstacle = page.getByTestId('memory-item-obstacle');
    await expect(obstacle).not.toContainText('زهقان');
    await obstacle.getByTestId('memory-obstacle-show').click();
    await expect(obstacle).toContainText('لما أكون زهقان بليل');
    await page.getByTestId('memory-filter-results').click();
    await expect(memory.locator('[data-testid^="memory-item-"]')).toHaveCount(2);
    const small = await memory.locator('button').evaluateAll((bs) => bs
      .map((b) => { const r = b.getBoundingClientRect(); return { n: (b.textContent || '').trim().slice(0, 24), w: r.width, h: r.height }; })
      .filter((x) => x.w && x.h && Math.min(x.w, x.h) < 43.5).map((x) => `${x.n} ${Math.round(x.w)}×${Math.round(x.h)}`));
    expect(small).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
});

test.describe('the redesign switch in Pi Browser', () => {
  test.skip(!configured, 'server not started with the redesign switch for e2e_redesign');
  test.use({ viewport: { width: 390, height: 844 }, userAgent: PI_BROWSER_UA, isMobile: true, hasTouch: true });

  test('the shell opens, every tab is at least 44×44, and nothing scrolls sideways', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    await page.goto('/app');
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    const sizes = await page.getByRole('navigation').last().getByRole('button').evaluateAll((bs) =>
      bs.map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    expect(sizes).toHaveLength(4);
    for (const s of sizes) expect(s).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
});

// «Me» made short; the side menu (docs/ME_DRAWER_DESIGN.md §9). Arabic and English, at the Pi Browser width.
test.describe('the side menu and the short Me', () => {
  test.skip(!configured, 'needs JWT_SECRET + LIFE_REDESIGN_ENABLED=true + LIFE_REDESIGN_USERS containing e2e_redesign');
  test.use({ viewport: { width: 390, height: 844 }, userAgent: PI_BROWSER_UA, isMobile: true, hasTouch: true });

  /** Every control inside `scope` that is smaller than 44 on either side, and any field under 16 px. */
  const tooSmall = (page: Page, scope: string) => page.evaluate((sel) => {
    const out: string[] = [];
    const box = document.querySelector(sel);
    if (!box) return [`no ${sel}`];
    for (const el of box.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary, [role="switch"]')) {
      if (el.closest('[data-reused]')) continue;   // reused parts keep their own sizes (as the Me test always allowed)
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (Math.min(r.width, r.height) < 43.5) out.push(`${el.tagName} «${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
      if (el.matches('input, select, textarea') && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`${el.tagName} font ${getComputedStyle(el).fontSize}`);
    }
    return out;
  }, scope);
  const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  // The size comes from ONE rule for the whole app (src/app/layout.tsx: every button, select and switch at least
  // 44×44; every field 16 px), not from each component. This test is what shows it reaches the controls that
  // appear only once a summary is opened — the memory editor and both measure forms (review of #171).
  test('the journey sheet with a summary opened: memory editing and both measure forms — every control 44×44, every field 16 px, nothing sideways (review of #171)', async ({ context, page }) => {
    await signIn(context, page, LISTED, await sign(LISTED));
    const at = new Date(Date.now() - 3 * 86_400_000).toISOString();
    await page.route('**/api/bff/life/journey', (r) => r.fulfill(ok({ keeping: true, entries: [
      { id: 'e1', problem: 'Phone at night', understanding: 'u', step: 'Phone in the kitchen', step_outcome: null, created_at: at, helped: 'A walk' },
      { id: 'e2', problem: 'Late lunch', understanding: 'u', step: null, step_outcome: null, created_at: at,
        measure_kind: 'RATING_1_5', measure_label: 'Energy', measure_period: 'DAY', baseline_value: 2, baseline_at: at },
    ] })));
    await page.goto('/app');
    const sheet = await fromMenu(page, 'journey');
    const check = async (what: string) => {
      expect(await tooSmall(page, '[data-testid="journey-sheet"]'), what).toEqual([]);
      expect(await sideways(page), what).toBe(true);
    };

    await sheet.getByText('Phone at night').click();
    await expect(sheet.getByRole('button', { name: 'Edit what Life remembers' })).toBeVisible();
    await check('summary opened');
    await sheet.getByRole('button', { name: 'Edit what Life remembers' }).click();
    await expect(sheet.locator('textarea').first()).toBeVisible();
    await check('memory editing (fields, feelings, save, cancel)');
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await sheet.getByRole('button', { name: '+ Record a measure (optional)' }).click();
    await sheet.getByRole('button', { name: 'A rating from 1 to 5' }).click();
    await check('measure, before (label, kind, period, 1–5, save, skip)');

    await sheet.getByText('Phone at night').click();                    // close it; open the measured one
    await sheet.getByText('Late lunch').click();
    await check('a measured summary');
    await sheet.getByRole('button', { name: 'Record it again now' }).click();
    await expect(sheet.getByRole('group').first()).toBeVisible();
    await check('measure, later (1–5, save, unknown, not measured, skip)');
  });

  for (const lang of [
    { code: 'ar', tabs: ['اليوم', 'أهدافي', 'عدسة', 'أنا'], side: 'right' as const, privacy: 'الخصوصية وما يقرأه المدرب', all: 'كل الإعدادات' },
    { code: 'en', tabs: ['Today', 'My goals', 'Lens', 'Me'], side: 'left' as const, privacy: 'Privacy and what the coach reads', all: 'All settings' },
  ]) {
    test(`${lang.code}: ☰ in the header of all four tabs (not on the coach card); the menu from the ${lang.side}; 44×44; nothing sideways; every part of the old Me reachable`, async ({ context, page }) => {
      await signIn(context, page, LISTED, await sign(LISTED), lang.code);
      await page.route('**/api/bff/life/skills', (r) => r.fulfill(ok({ skills: ['A', 'B', 'C', 'D'].map((n, i) => ({ id: `s${i}`, name: n, level: 'LEARNING', source: 'SELF_DECLARED', created_at: '', updated_at: '' })) })));
      await page.route('**/api/bff/life/conversations', (r) => r.fulfill(ok({ keeping: true, configured: true, conversations: [
        { id: 'c1', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), readable: true, preview: 'a kept talk', message_count: 4 },
      ] })));
      await page.goto('/app');
      const nav = page.getByRole('navigation').last();

      // ☰ in the header, the same control on every tab; the coach card has none.
      await expect(page.getByTestId('today-coach')).toBeVisible();
      await expect(page.getByTestId('today-coach').getByText('☰')).toHaveCount(0);
      for (const t of lang.tabs) {
        await nav.getByRole('button', { name: t, exact: true }).click();
        const b = page.locator('header').getByTestId('menu-button');
        await expect(b).toBeVisible();
        const r = (await b.boundingBox())!;
        expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(43.5);
        await expect(page.getByTestId('menu-button')).toHaveCount(1);
      }

      // The menu: from the reading side, focus inside, 44×44, nothing sideways.
      await page.getByTestId('menu-button').click();
      const menu = page.getByTestId('side-menu');
      await expect(menu).toBeVisible();
      await expect(page.getByTestId('menu-button')).toHaveAttribute('aria-expanded', 'true');
      await expect(menu.getByText('a kept talk')).toBeVisible();
      const m = (await menu.boundingBox())!;
      const vw = page.viewportSize()!.width;
      if (lang.side === 'right') expect(Math.abs(m.x + m.width - vw)).toBeLessThanOrEqual(1);
      else expect(m.x).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="side-menu"]'))).toBe(true);
      expect(await tooSmall(page, '[data-testid="side-menu"]')).toEqual([]);
      expect(await sideways(page)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      await expect(page.getByTestId('menu-button')).toBeFocused();

      // Each sheet from the menu: one dialog, 44×44, nothing sideways; closing it gives focus back to ☰.
      for (const item of ['journey', 'skills', 'privacy', 'pro'] as const) {
        const sheet = await fromMenu(page, item);
        await expect(page.getByRole('dialog')).toHaveCount(1);
        if (item === 'privacy') {
          await expect(sheet).toContainText(lang.privacy);
          for (const id of ['me-privacy', 'me-words', 'me-patterns']) await expect(sheet.getByTestId(id)).toBeVisible();
        }
        expect(await tooSmall(page, `[data-testid="${item}-sheet"]`)).toEqual([]);
        expect(await sideways(page)).toBe(true);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByTestId('menu-button')).toBeFocused();
      }

      // Me, short: identity, skills (3, then +1), counts, budget, «All settings». Settings from both ways in.
      await nav.getByRole('button', { name: lang.tabs[3], exact: true }).click();
      await expect(page.getByTestId('me-skills-more')).toBeVisible();
      await expect(page.getByTestId('me-skills').getByText('D', { exact: true })).toHaveCount(0);
      for (const gone of ['me-privacy', 'me-words', 'me-patterns', 'me-settings', 'me-delete']) await expect(page.getByTestId(gone)).toHaveCount(0);
      expect(await tooSmall(page, 'main')).toEqual([]);
      expect(await sideways(page)).toBe(true);
      await page.getByRole('button', { name: lang.all }).click();
      const settings = page.getByTestId('settings-sheet');
      for (const id of ['me-settings', 'me-more', 'me-delete']) await expect(settings.getByTestId(id)).toBeAttached();
      expect(await tooSmall(page, '[data-testid="settings-sheet"]')).toEqual([]);
      expect(await sideways(page)).toBe(true);
      await page.keyboard.press('Escape');
      await page.getByTestId('menu-button').click();
      await page.getByTestId('menu-settings').click();
      await expect(page.getByTestId('side-menu')).toHaveCount(0);
      await expect(page.getByTestId('settings-sheet')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(1);
    });
  }
});
