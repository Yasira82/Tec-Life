/**
 * The old design's flows, run on the redesign (transition review, docs/OLD_DESIGN_REMOVAL_REVIEW.md §2.3, T5).
 *
 * `life.spec.ts`, `session.spec.ts` and `touch-targets.spec.ts` sign in with an unsigned token, so the server gives
 * them the OLD shell — they have never run on the redesign. Before the old design can go, each flow they cover runs
 * here on the new one: the same assertions where the redesign does the same thing, its own where it does it its own
 * way. The old suites stay until the removal PR deletes them with the old shell.
 *
 * The server is started as for redesign.spec.ts (JWT_SECRET + LIFE_REDESIGN_ENABLED + LIFE_REDESIGN_USERS=e2e_redesign,
 * .github/workflows/e2e.yml); the token is signed with that test secret, so the server's real check puts this
 * session on the redesign. The suite skips when the switch is not configured.
 */
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { SignJWT } from 'jose';

const SECRET = process.env.JWT_SECRET;
const LISTED = 'e2e_redesign';
const configured = !!SECRET && process.env.LIFE_REDESIGN_ENABLED === 'true'
  && (process.env.LIFE_REDESIGN_USERS ?? '').split(',').includes(LISTED);
const USER = { id: `id-${LISTED}`, piUsername: LISTED, username: LISTED };
const MARKER = 'ZQX-private-marker-7781';

const ok = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
const sign = () => new SignJWT({ sub: USER.id, pi_username: LISTED })
  .setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(SECRET!));

async function signedIn(context: BrowserContext, page: Page) {
  await context.addCookies([
    { name: 'tec_access_token', value: await sign(), domain: 'localhost', path: '/' },
    { name: 'tec_user', value: encodeURIComponent(JSON.stringify(USER)), domain: 'localhost', path: '/' },
    { name: 'tec_csrf', value: 'e2e-csrf', domain: 'localhost', path: '/' },
  ]);
  await page.route('**/api/auth/me**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: true, user: USER }) }));
  await page.route('**/api/referral**', (r) => r.fulfill(ok({ code: 'E2E', url: 'http://localhost:3000/?ref=E2E', count: 0 })));
}

type Goal = { id: string; title: string; description: string | null; area: string | null; status: 'ACTIVE' | 'DONE'; progress: number; target_amount: number | null; created_at: string; updated_at: string };
type Skill = { id: string; name: string; level: string; source: 'SELF_DECLARED'; created_at: string; updated_at: string };

/** An in-memory Life: goals, skills and budget caps are kept for the test; everything else answers its real, empty shape. */
async function fakeLife(page: Page, counted: string[] = []) {
  const goals: Goal[] = []; const skills: Skill[] = []; const caps: { category: string; cap_pi: string }[] = [];
  const now = () => new Date().toISOString();
  await page.route('**/api/bff/**', async (route) => {
    const req = route.request(); const p = new URL(req.url()).pathname; const m = req.method();
    const body = () => (req.postDataJSON() ?? {}) as Record<string, unknown>;
    if (p.startsWith('/api/bff/life/admin/')) return route.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"Forbidden"}' });
    if (p === '/api/bff/life/session/count') { counted.push(String(body().metric)); return route.fulfill(ok({})); }
    if (p === '/api/bff/life/talk') return route.fulfill(ok({ reply: 'I hear you. When did it last happen?' }));
    if (p === '/api/bff/life/summary') return route.fulfill(ok({ summary: { problem: 'You stay up late', understanding: 'It starts with scrolling', step: null } }));
    if (p === '/api/bff/life/goals' && m === 'GET') return route.fulfill(ok({ goals }));
    if (p === '/api/bff/life/goals' && m === 'POST') {
      const b = body();
      const g: Goal = { id: `g${goals.length + 1}`, title: String(b.title), description: typeof b.description === 'string' ? b.description : null,
        area: typeof b.area === 'string' ? b.area : null, status: 'ACTIVE', progress: 0,
        target_amount: typeof b.target_amount === 'number' ? b.target_amount : null, created_at: now(), updated_at: now() };
      goals.push(g); return route.fulfill(ok({ goal: g }));
    }
    if (p === '/api/bff/life/goals/last-progress') return route.fulfill(ok({ goals: [] }));
    const gm = p.match(/^\/api\/bff\/life\/goals\/([^/]+)(\/progress)?$/);
    if (gm) {
      const g = goals.find((x) => x.id === gm[1]); if (!g) return route.fulfill({ status: 404, body: '{}' });
      if (m === 'DELETE') { goals.splice(goals.indexOf(g), 1); return route.fulfill(ok({})); }
      if (gm[2]) g.progress = Math.min(g.target_amount ?? Infinity, g.progress + Number(body().delta ?? 0));
      else { const b = body(); if (b.status === 'ACTIVE' || b.status === 'DONE') g.status = b.status; }
      g.updated_at = now(); return route.fulfill(ok({ goal: g }));
    }
    if (p === '/api/bff/life/skills' && m === 'GET') return route.fulfill(ok({ skills }));
    if (p === '/api/bff/life/skills' && m === 'POST') {
      const s: Skill = { id: `s${skills.length + 1}`, name: String(body().name), level: String(body().level ?? 'LEARNING'), source: 'SELF_DECLARED', created_at: now(), updated_at: now() };
      skills.push(s); return route.fulfill(ok({ skill: s }));
    }
    if (p === '/api/bff/life/budget' && m === 'GET') return route.fulfill(ok({
      period: '2026-12', lines: caps.map((c) => ({ category: c.category, cap_pi: c.cap_pi, spent_pi: '2.5', pct: 6.25, over: false })),
      unallocated: [], spent_total: '2.5', spent_status: null,
    }));
    if (p === '/api/bff/life/budget' && m === 'PUT') { const b = body(); caps.push({ category: String(b.category), cap_pi: String(b.cap_pi) }); return route.fulfill(ok({ period: '2026-12', caps })); }
    if (p === '/api/bff/life/journey' && m === 'GET') return route.fulfill(ok({ keeping: false, entries: [] }));
    if (p === '/api/bff/life/journey') return route.fulfill(ok({ entry: { id: 'j1', step_outcome: null, created_at: now(), ...(req.postDataJSON() ?? {}) } }));
    if (p === '/api/bff/life/conversations') return route.fulfill(ok({ keeping: false, configured: true, conversations: [] }));
    if (p === '/api/bff/subscription') return route.fulfill(ok({ subscription: { plan: 'FREE', isActive: false, isExpired: false, daysRemaining: null } }));
    if (p === '/api/bff/life/trajectory') return route.fulfill(ok({ trajectory: { window_days: 7, entries: 0, active_days: 0, pi_logged: 0, pi_per_week: 0, first_entry_at: null, completed_in_window: 0, projectable: false, goals: [] } }));
    if (p === '/api/bff/life/consent' && m === 'GET') return route.fulfill(ok({ consent: [] }));
    if (p === '/api/bff/life/future') return route.fulfill(ok({ vision: null, areas: [] }));
    if (p === '/api/bff/life/self') return route.fulfill(ok({ statement: null }));
    if (p === '/api/bff/life/preferences') return route.fulfill(ok({ preferences: {} }));
    if (p === '/api/bff/life/intent') return route.fulfill(ok({ signals: [] }));
    if (p === '/api/bff/life/words/settings') return route.fulfill(ok({ granted: false, kinds: [], hidden: [] }));
    if (p === '/api/bff/life/memory/answers') return route.fulfill(ok({ keeping: true, answers: [] }));
    if (p === '/api/bff/life/patterns/settings') return route.fulfill(ok({ granted: false }));
    if (p === '/api/bff/life/cashflow') return route.fulfill(ok({ period: '2026-12', in: null, in_status: 503, out: { total: '2.5', lines: [{ label: 'ecommerce', amount_pi: '2.5', at: null }] }, out_status: null, net: null }));
    return route.fulfill(ok({}));
  });
}

const tab = (page: Page, name: string) => page.getByRole('navigation').last().getByRole('button', { name, exact: true }).click();

test.describe('the old design\'s flows, on the redesign', () => {
  test.skip(!configured, 'server not started with the redesign switch for e2e_redesign');
  test.use({ viewport: { width: 390, height: 844 } });

  // life.spec «a goal is added, logged against, and reaches its target»
  test('a goal with a π target is added, logged against, reaches its target, and is marked done', async ({ context, page }) => {
    await signedIn(context, page); await fakeLife(page);
    await page.goto('/app');
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    await tab(page, 'My goals');
    await page.getByTestId('goal-new').click();
    await page.getByLabel('Goal', { exact: true }).fill('Save 10 π');
    await page.getByLabel('π target (optional)').fill('10');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const priority = page.getByTestId('goal-priority');
    await expect(priority).toContainText('Save 10 π');
    await priority.getByPlaceholder('+ π amount').fill('10');
    await priority.getByRole('button', { name: 'Log', exact: true }).click();
    // At its target the goal stays ACTIVE — it is the person's to close (C-106): the card says 10π of 10π, and
    // «Mark done» is in its sheet.
    await expect(priority).toContainText('10π of 10π');
    await priority.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Mark done', exact: true }).click();
    await page.getByRole('button', { name: /Completed/ }).click();
    await expect(page.getByTestId('goal-row-g1')).toContainText('Save 10 π');
  });

  // life.spec «a goal proposed by TEC AI opens filled in, and exists only after Add»
  test('a goal proposed by TEC AI opens filled in on My goals, and exists only after Save', async ({ context, page }) => {
    await signedIn(context, page); await fakeLife(page);
    await page.goto('/app?goal=Save%2010%20%CF%80&target=10&ref=ABC');
    await expect(page.getByLabel('Goal', { exact: true })).toHaveValue('Save 10 π');
    await expect(page.getByLabel('π target (optional)')).toHaveValue('10');
    await expect(page).toHaveURL(/\/app\?ref=ABC$/);              // the two keys are consumed
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('goal-priority')).toContainText('Save 10 π');
  });

  // life.spec «a skill is added on the ladder»
  test('a skill is added on the ladder, in Me', async ({ context, page }) => {
    await signedIn(context, page); await fakeLife(page);
    await page.goto('/app');
    await tab(page, 'Me');
    // Me lists the skills one line each; «Manage» opens the old screen's own Skills editor in a sheet.
    await page.getByTestId('me-skills').getByRole('button', { name: 'Manage', exact: true }).click();
    await page.getByPlaceholder('Add a skill').fill('TypeScript');
    await page.getByRole('button', { name: 'Add', exact: true }).first().click();
    const sheet = page.getByRole('dialog', { name: 'Skills' });
    await expect(sheet.getByText('TypeScript')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Learning', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  // life.spec «a budget cap is set on Home and the unknown side of the cash flow is said, not zeroed»
  test('a budget cap is set in Me; Lens › Month says the unread side, never a zero', async ({ context, page }) => {
    await signedIn(context, page); await fakeLife(page);
    await page.goto('/app');
    await tab(page, 'Me');
    await page.getByTestId('budget-add-open').click();
    const form = page.getByTestId('budget-add');
    await form.locator('select').selectOption('ecommerce');
    await form.locator('input[inputmode="decimal"]').fill('40');
    await form.getByRole('button').first().click();
    await expect(page.getByTestId('budget-ecommerce')).toContainText('40');
    await expect(page.getByTestId('budget-ecommerce')).toContainText('2.5');
    // The cash flow's income side could not be read: it is said, and there is no net — never a zero.
    await tab(page, 'Lens');
    await page.getByRole('button', { name: 'Month', exact: true }).click();
    await expect(page.getByTestId('money-in-value')).not.toContainText('π');
    await expect(page.getByTestId('money-net')).not.toContainText('π');
    await expect(page.getByTestId('money-out-value')).toContainText('2.5');
  });

  // touch-targets.spec «the page can be zoomed»
  test('the page can be zoomed', async ({ context, page }) => {
    await signedIn(context, page); await fakeLife(page);
    await page.goto('/app');
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    const viewports = await page.locator('meta[name="viewport"]').evaluateAll((ms) => ms.map((m) => m.getAttribute('content') ?? ''));
    expect(viewports.length).toBeGreaterThan(0);
    for (const v of viewports) expect(v).not.toMatch(/maximum-scale|user-scalable\s*=\s*(no|0)/i);
  });
});

// session.spec — G5 (KB First Session Spec §7–§8): the person's words go to Life's talk route only; a summary is kept
// only once confirmed; full conversations only after the tap. Run from Today's coach button, the redesign's entry.
test.describe('G5 on the redesign — the conversation\'s words go nowhere else', () => {
  test.skip(!configured, 'server not started with the redesign switch for e2e_redesign');
  test.use({ viewport: { width: 390, height: 844 } });

  const capture = (page: Page) => {
    const seen: { where: string; text: string }[] = [];
    page.on('request', (r) => seen.push({ where: `${r.method()} ${new URL(r.url()).pathname.replace(/[0-9a-f-]{36}$/, ':id')}`, text: [r.url(), JSON.stringify(r.headers()), r.postData() ?? ''].join('\n') }));
    page.on('websocket', (ws) => ws.on('framesent', (f) => seen.push({ where: `ws ${ws.url()}`, text: String(f.payload) })));
    return seen;
  };
  const storedHolds = (page: Page) => page.evaluate(() => {
    const dump = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).join('|');
    return `${dump(localStorage)}\n${dump(sessionStorage)}\n${document.cookie}\n${location.href}`;
  });
  // No database in IndexedDB at all, as e2e/session.spec.ts asserts on the old design: a store
  // there could hold the words under a key this marker search would never see.
  const indexedDbNames = (page: Page) => page.evaluate(async () =>
    (await (indexedDB as IDBFactory & { databases?: () => Promise<{ name?: string }[]> }).databases?.() ?? []).map((d) => d.name));
  const start = async (page: Page) => {
    await page.goto('/app');
    await expect(page.locator('main[data-design="new"]')).toBeVisible();
    await page.getByRole('button', { name: 'Talk to your coach' }).click();
  };

  test('the words go to Life\'s talk route and nowhere else; nothing is left in storage', async ({ context, page }) => {
    const seen = capture(page); const counted: string[] = [];
    await signedIn(context, page); await fakeLife(page, counted);
    await start(page);
    await expect(page.getByText('what you write is sent to an AI model', { exact: false })).toBeVisible();
    expect(seen.filter((r) => r.where.includes('/life/talk'))).toEqual([]);
    await page.getByRole('button', { name: 'I agree — start' }).click();
    await page.getByRole('textbox').fill(`problem ${MARKER}`);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('I hear you. When did it last happen?')).toBeVisible();
    await page.getByRole('button', { name: 'End the conversation' }).click();
    await page.getByRole('button', { name: 'Somewhat' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.waitForTimeout(500);
    const carrying = seen.filter((r) => r.text.includes(MARKER));
    expect(carrying.map((r) => r.where)).toEqual(['POST /api/bff/life/talk']);
    // The stage-1 counts the session sends; `r_seen` (F3, the redesign shown) is the shell's, not the session's.
    expect(counted.filter((m) => m !== 'r_seen')).toEqual(['s2_started', 's7_reached', 'm6_somewhat']);
    expect(await storedHolds(page)).not.toContain(MARKER);
    expect(await indexedDbNames(page)).toEqual([]);
    await expect(page.getByText(`problem ${MARKER}`)).toHaveCount(0);
  });

  test('keeping a summary: the words go to talk and summary only; what is kept is the confirmed summary', async ({ context, page }) => {
    const seen = capture(page);
    await signedIn(context, page); await fakeLife(page);
    await start(page);
    await page.getByRole('button', { name: 'I agree — start' }).click();
    await page.getByRole('textbox').fill(`problem ${MARKER}`);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('I hear you. When did it last happen?')).toBeVisible();
    await page.getByRole('button', { name: 'End the conversation' }).click();
    await page.getByRole('button', { name: 'Write the summary' }).click();
    await expect(page.getByText('Keeping turns on', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Turn on and keep' }).click();
    await expect(page.getByText('Kept in My journey.')).toBeVisible();
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.waitForTimeout(500);
    expect(seen.filter((r) => r.text.includes(MARKER)).map((r) => r.where)).toEqual(['POST /api/bff/life/talk', 'POST /api/bff/life/summary']);
    const kept = seen.filter((r) => r.where === 'POST /api/bff/life/journey');
    expect(kept).toHaveLength(1);
    expect(kept[0]!.text).toContain('You stay up late');
    expect(seen.filter((r) => r.where === 'PUT /api/bff/life/consent').map((r) => r.text.split('\n').at(-1)))
      .toEqual([JSON.stringify({ consent: { JOURNEY: true } })]);
    expect(await storedHolds(page)).not.toContain(MARKER);
    expect(await indexedDbNames(page)).toEqual([]);
  });

  test('keeping full conversations: only after the tap, and only to Life\'s own conversation route', async ({ context, page }) => {
    const seen = capture(page);
    await signedIn(context, page); await fakeLife(page);
    await start(page);
    await page.getByRole('button', { name: 'Keep my full conversations' }).click();
    await expect(page.getByText('Your full conversation is kept', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'I agree — start' }).click();
    await page.getByRole('textbox').fill(`problem ${MARKER}`);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('I hear you. When did it last happen?')).toBeVisible();
    await page.waitForTimeout(500);
    const carrying = [...new Set(seen.filter((r) => r.text.includes(MARKER)).map((r) => r.where))];
    expect(carrying.sort()).toEqual(['POST /api/bff/life/talk', 'PUT /api/bff/life/conversations/:id']);
    expect(await storedHolds(page)).not.toContain(MARKER);
    expect(await indexedDbNames(page)).toEqual([]);
  });
});
