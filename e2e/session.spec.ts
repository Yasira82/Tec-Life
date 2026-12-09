/**
 * G5, browser side — Life's conversation; only a summary the person confirms is kept
 * (KB First Session Spec §7 G5, §8).
 *
 * A marker is typed into the conversation. Every request the page makes — fetch,
 * XHR, sendBeacon, image/script loads, WebSocket frames — is captured with its URL,
 * headers and body. The marker may appear in ONE place: the body of the POST to
 * Life's own talk route. Anywhere else — or in any storage after Finish — and the
 * conversation is not as private as the screen says.
 */
import { test, expect, type Page } from '@playwright/test';

const USER   = { id: 'e2e-user', piUsername: 'e2e_pioneer', username: 'e2e_pioneer' };
const MARKER = 'ZQX-private-marker-7781';
const ok = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });

async function signedIn(page: Page) {
  await page.context().addCookies([
    { name: 'tec_access_token', value: 'e2e-token', domain: 'localhost', path: '/' },
    { name: 'tec_user', value: encodeURIComponent(JSON.stringify(USER)), domain: 'localhost', path: '/' },
    { name: 'tec_csrf', value: 'e2e-csrf', domain: 'localhost', path: '/' },
  ]);
}

/** The BFF answered here, so the page renders as signed in with an empty Life. */
async function fakeBff(page: Page, counted: string[]) {
  // Server-side state lets the browser verify persistence across a fresh read and reload.
  let journeyKeeping = false;
  const journeyEntries: Record<string, unknown>[] = [];
  await page.route('**/api/bff/**', async (route) => {
    const req = route.request(); const p = new URL(req.url()).pathname;
    if (p === '/api/bff/life/session/count') { counted.push(String((req.postDataJSON() ?? {}).metric)); return route.fulfill(ok({})); }
    if (p === '/api/bff/life/talk')          return route.fulfill(ok({ reply: 'I hear you. When did it last happen?' }));
    if (p === '/api/bff/life/summary')       return route.fulfill(ok({ summary: { problem: 'You stay up late', understanding: 'It starts with scrolling', step: null } }));
    if (p === '/api/bff/life/consent' && req.method() === 'PUT') {
      journeyKeeping = (req.postDataJSON() as { consent?: { JOURNEY?: boolean } })?.consent?.JOURNEY === true;
      return route.fulfill(ok({}));
    }
    if (p === '/api/bff/life/journey' && req.method() === 'GET') return route.fulfill(ok({ keeping: journeyKeeping, entries: journeyEntries }));
    if (p === '/api/bff/life/conversations') return route.fulfill(ok({ keeping: false, configured: true, conversations: [] }));
    if (p === '/api/bff/life/journey' && req.method() === 'POST') {
      // The fake backend enforces the same consent boundary as production: no write before JOURNEY consent.
      if (!journeyKeeping) {
        return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'journey_consent_required' }) });
      }
      const entry = { id: 'j1', step_outcome: null, created_at: '2026-10-17T10:00:00.000Z', ...(req.postDataJSON() ?? {}) };
      journeyEntries.unshift(entry);
      return route.fulfill(ok({ entry }));
    }
    if (p === '/api/bff/life/goals')        return route.fulfill(ok({ goals: [] }));
    if (p === '/api/bff/life/skills')       return route.fulfill(ok({ skills: [] }));
    if (p === '/api/bff/life/trajectory')   return route.fulfill(ok({ projectable: false, reason: 'not_enough_data', goals: [] }));
    if (p === '/api/bff/life/activity')     return route.fulfill(ok([]));
    if (p === '/api/bff/subscription')      return route.fulfill(ok({ subscription: { plan: 'FREE', isActive: false, isExpired: false, daysRemaining: null } }));
    if (p === '/api/bff/life/budget')       return route.fulfill(ok({ period: '2026-10', lines: [], unallocated: [], spent_total: '0', spent_status: null }));
    if (p === '/api/bff/life/cashflow')     return route.fulfill(ok({ period: '2026-10', in: null, in_status: 503, out: null, out_status: 503, net: null }));
    return route.fulfill(ok({}));
  });
  await page.route('**/api/referral**', (route) => route.fulfill(ok({ code: 'E2E', url: 'http://localhost:3000/?ref=E2E', count: 0 })));
}

test('the conversation\'s words go to Life\'s talk route and nowhere else', async ({ page }) => {
  const seen: { where: string; text: string }[] = [];
  const counted: string[] = [];
  page.on('request', (r) => {
    seen.push({ where: `${r.method()} ${new URL(r.url()).pathname}`, text: [r.url(), JSON.stringify(r.headers()), r.postData() ?? ''].join('\n') });
  });
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => seen.push({ where: `ws ${ws.url()}`, text: String(f.payload) }));
  });

  await signedIn(page);
  await fakeBff(page, counted);
  await page.goto('/app');

  await page.getByRole('button', { name: 'Start' }).first().click();   // the entry on Home
  await expect(page.getByText('what you write is sent to an AI model', { exact: false })).toBeVisible();
  await expect(page.getByText('Groq', { exact: false })).toHaveCount(0);   // no vendor name on screen (owner, 2026-10-20)
  // Nothing goes anywhere before the person agrees.
  expect(seen.filter((r) => r.where.includes('/life/talk'))).toEqual([]);
  await page.getByRole('button', { name: 'I agree — start' }).click();

  await page.getByRole('textbox').fill(`problem ${MARKER}`);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('I hear you. When did it last happen?')).toBeVisible();
  await page.getByRole('button', { name: 'End the conversation' }).click();
  await page.getByRole('button', { name: 'Somewhat' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();

  // Let any late beacon or keepalive request go out before reading the log.
  await page.waitForTimeout(500);

  const carrying = seen.filter((r) => r.text.includes(MARKER));
  expect(carrying.map((r) => r.where), `requests carrying the person's text:\n${carrying.map((r) => r.where).join('\n')}`)
    .toEqual(['POST /api/bff/life/talk']);
  expect(counted).toEqual(['s2_started', 's7_reached', 'm6_somewhat']);

  const stored = await page.evaluate(() => {
    const dump = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).join('|');
    return `${dump(localStorage)}\n${dump(sessionStorage)}\n${document.cookie}\n${location.href}`;
  });
  expect(stored).not.toContain(MARKER);

  const idb = await page.evaluate(async () =>
    (await (indexedDB as IDBFactory & { databases?: () => Promise<{ name?: string }[]> }).databases?.() ?? []).map((d) => d.name));
  expect(idb).toEqual([]);

  // Finish dropped the words: they are no longer on the page.
  await expect(page.getByText(`problem ${MARKER}`)).toHaveCount(0);
});

test('journey writes are rejected until the person enables JOURNEY consent', async ({ page }) => {
  await signedIn(page);
  await fakeBff(page, []);
  await page.goto('/app');

  const status = await page.evaluate(async () => {
    const response = await fetch('/api/bff/life/journey', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problem: 'must not be kept', understanding: 'without consent', step: null }),
    });
    return response.status;
  });
  expect(status).toBe(403);
});

test('keeping a summary: the conversation goes to talk and summary only; what is kept is the confirmed summary', async ({ page }) => {
  const seen: { where: string; text: string }[] = [];
  page.on('request', (r) => {
    seen.push({ where: `${r.method()} ${new URL(r.url()).pathname}`, text: [r.url(), JSON.stringify(r.headers()), r.postData() ?? ''].join('\n') });
  });
  page.on('websocket', (ws) => ws.on('framesent', (f) => seen.push({ where: `ws ${ws.url()}`, text: String(f.payload) })));

  await signedIn(page);
  await fakeBff(page, []);
  await page.goto('/app');
  await page.getByRole('button', { name: 'Start' }).first().click();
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

  const carrying = seen.filter((r) => r.text.includes(MARKER)).map((r) => r.where);
  expect(carrying).toEqual(['POST /api/bff/life/talk', 'POST /api/bff/life/summary']);

  const kept = seen.filter((r) => r.where === 'POST /api/bff/life/journey');
  expect(kept).toHaveLength(1);
  expect(kept[0]!.text).toContain('You stay up late');
  expect(seen.filter((r) => r.where === 'PUT /api/bff/life/consent').map((r) => r.text.split('\n').at(-1)))
    .toEqual([JSON.stringify({ consent: { JOURNEY: true } })]);

  // Initial journey read + a fresh read after POST; the mock is backed by server-side state.
  expect(seen.filter((r) => r.where === 'GET /api/bff/life/journey').length).toBeGreaterThanOrEqual(2);

  // A new page state must still show the saved summary.
  await page.reload();
  await page.getByRole('button', { name: 'Start' }).first().waitFor();
  await page.getByRole('button', { name: 'My journey — conversations and summaries' }).click();
  const savedSummary = page.getByRole('button', { name: /You stay up late/ });
  await expect(savedSummary).toBeVisible();
  await savedSummary.click();
  await expect(page.getByText('It starts with scrolling', { exact: true })).toBeVisible();

  const stored = await page.evaluate(() => {
    const dump = (st: Storage) => Array.from({ length: st.length }, (_, i) => `${st.key(i)}=${st.getItem(st.key(i)!)}`).join('|');
    return `${dump(localStorage)}\n${dump(sessionStorage)}\n${document.cookie}\n${location.href}`;
  });
  expect(stored).not.toContain(MARKER);
});

test('keeping full conversations: only after the tap, and only to Life\'s own conversation route', async ({ page }) => {
  const seen: { where: string; text: string }[] = [];
  page.on('request', (r) => seen.push({ where: `${r.method()} ${new URL(r.url()).pathname.replace(/[0-9a-f-]{36}$/, ':id')}`, text: [r.url(), JSON.stringify(r.headers()), r.postData() ?? ''].join('\n') }));
  page.on('websocket', (ws) => ws.on('framesent', (f) => seen.push({ where: `ws ${ws.url()}`, text: String(f.payload) })));

  await signedIn(page);
  await fakeBff(page, []);
  await page.goto('/app');
  await page.getByRole('button', { name: 'Start' }).first().click();
  await page.getByRole('button', { name: 'Keep my full conversations' }).click();
  await expect(page.getByText('Your full conversation is kept', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'I agree — start' }).click();
  await page.getByRole('textbox').fill(`problem ${MARKER}`);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('I hear you. When did it last happen?')).toBeVisible();
  await page.waitForTimeout(500);

  const carrying = [...new Set(seen.filter((r) => r.text.includes(MARKER)).map((r) => r.where))];
  expect(carrying.sort()).toEqual(['POST /api/bff/life/talk', 'PUT /api/bff/life/conversations/:id']);
  const stored = await page.evaluate(() => {
    const dump = (st: Storage) => Array.from({ length: st.length }, (_, i) => `${st.key(i)}=${st.getItem(st.key(i)!)}`).join('|');
    return `${dump(localStorage)}\n${dump(sessionStorage)}\n${document.cookie}\n${location.href}`;
  });
  expect(stored).not.toContain(MARKER);
});
