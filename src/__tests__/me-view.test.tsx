/**
 * The redesign's Me, made short, and the side menu that took the rest (docs/ME_DRAWER_DESIGN.md §9):
 *   - Me shows who I am, a skills summary, the journey's counts, the budget and «All settings» — nothing else;
 *   - the menu's items open their sheets, one layer at a time, and focus goes back to ☰ (reviewer, #170);
 *   - «All settings» and ⚙️ open the SAME Settings sheet; delete then log out are its last two;
 *   - nothing of privacy is read before its sheet opens;
 *   - a deletion in the privacy sheet refreshes Me, and an older read never wins (reviewer, #170).
 * The real shell is rendered, so the wiring between the menu, the sheets and Me is what is tested.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import React from 'react';
import { Shell } from '../app/app/redesign/NewApp';
import { meCopy } from '@/lib/life/me-copy';
import { menuCopy } from '@/lib/life/menu-copy';
import { en } from '@/lib/i18n/dictionaries/en';
import { LocaleProvider } from '@/lib/i18n';

vi.mock('@yasser172/tec-auth', () => ({ usePiAuth: () => ({ user: null, isAuthenticated: true, logout: vi.fn() }) }));

const m = meCopy('en');
const mc = menuCopy('en');
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const skill = (id: string, name: string, level = 'PRACTISING') => ({ id, name, level, source: 'SELF_DECLARED', created_at: '', updated_at: '' });
const entries = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, problem: `p${i}`, understanding: 'u', step: null, step_outcome: null, created_at: '2026-11-20T10:00:00.000Z' }));

let calls: { url: string; method: string; body: string }[];
let db: { journey: number; convs: number; statement: string | null; consent: Record<string, boolean>; skills: ReturnType<typeof skill>[] };
/** A GET held back until the test releases it — a read that answers late. */
let hold: { url: string; held: boolean; release?: () => void; read?: Promise<void> } | null;

beforeEach(() => {
  calls = []; hold = null;
  db = { journey: 2, convs: 1, statement: 'someone who plans first', consent: { JOURNEY: true, CONVERSATIONS: true },
    skills: [skill('s1', 'Graphic design'), skill('s2', 'Writing', 'PROFICIENT')] };
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET'; const body = typeof init?.body === 'string' ? init.body : '';
    calls.push({ url, method, body });
    const answer = (): Response => {
      if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => ({ authenticated: true, user: { piUsername: 'sara' } }) } as Response;
      if (url === '/api/bff/life/skills') return ok({ skills: db.skills });
      if (url === '/api/bff/life/journey') return ok({ keeping: db.consent.JOURNEY, entries: db.consent.JOURNEY ? entries(db.journey) : [] });
      if (url === '/api/bff/life/conversations') return ok({ keeping: db.consent.CONVERSATIONS, configured: true,
        conversations: db.consent.CONVERSATIONS ? entries(db.convs).map((e) => ({ ...e, updated_at: e.created_at, readable: true, preview: 'a talk', message_count: 4 })) : [] });
      if (url === '/api/bff/life/self') return ok({ keeping: db.consent.JOURNEY, statement: db.consent.JOURNEY ? db.statement : null });
      if (url === '/api/bff/life/consent' && method === 'PUT') {
        for (const [k, v] of Object.entries(JSON.parse(body).consent as Record<string, boolean>)) {
          db.consent[k] = v;
          if (!v && k === 'JOURNEY') { db.journey = 0; db.statement = null; }
          if (!v && k === 'CONVERSATIONS') db.convs = 0;
        }
        return ok({ consent: Object.entries(db.consent).map(([category, granted]) => ({ category, granted })) });
      }
      if (url === '/api/bff/life/consent') return ok({ consent: Object.entries(db.consent).map(([category, granted]) => ({ category, granted })) });
      if (url === '/api/bff/life/preferences') return ok({ preferences: {} });
      if (url === '/api/bff/life/intent') return ok({ intent: null });
      if (url.startsWith('/api/bff/life/admin/')) return { ok: false, status: 403, json: async () => ({}) } as Response;
      return ok({});
    };
    if (hold && !hold.held && hold.url === url && method === 'GET') {
      // Answered with the server as it is NOW, but only when released: a read started before a change.
      hold.held = true;
      const a = answer();
      let bodyRead!: () => void;
      hold.read = new Promise<void>((r) => { bodyRead = r; });
      const signalled = { ...a, json: async () => { const b = await a.json(); bodyRead(); return b; } } as Response;
      return new Promise<Response>((r) => { hold!.release = () => r(signalled); });
    }
    return answer();
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

/** The shell, on Me. `beforeMe` runs after Today's first reads, before Me makes its own. */
const onMe = (beforeMe?: () => void) => {
  render(<Shell />);
  beforeMe?.();
  fireEvent.click(screen.getByRole('button', { name: en.life.v2.tabs.me }));
};
const menuButton = () => screen.getByTestId('menu-button');
const openMenu = () => { fireEvent.click(menuButton()); return screen.getByTestId('side-menu'); };
const dialogs = () => document.querySelectorAll('[role="dialog"]').length;
const reads = (url: string) => calls.filter((c) => c.url === url && c.method === 'GET').length;
const counts = () => screen.getByTestId('journey-counts').textContent;

describe('Me, made short (§3)', () => {
  it('shows identity, skills, journey, budget and «All settings» — in that order — and nothing that moved', async () => {
    onMe();
    await screen.findByText('Graphic design');
    const ids = [...document.querySelectorAll('[data-testid^="me-"]')].map((e) => e.getAttribute('data-testid'));
    expect(ids).toEqual(['me-identity', 'me-skills', 'me-journey', 'me-budget', 'me-all-settings']);
    await waitFor(() => expect(screen.getByTestId('me-identity').textContent).toContain('@sara'));
    for (const gone of ['me-privacy', 'me-words', 'me-patterns', 'me-settings', 'me-more', 'me-delete', 'admin-readings'])
      expect(screen.queryByTestId(gone)).toBeNull();
    expect(screen.queryByRole('button', { name: en.life.settings.logout })).toBeNull();
    expect(document.querySelector('[data-reused="life-pro"]')).toBeNull();
  });

  it('the skills summary: the first three, then «+N», which opens the same sheet as Manage', async () => {
    db.skills = ['A', 'B', 'C', 'D', 'E'].map((n, i) => skill(`s${i}`, n));
    onMe();
    const list = screen.getByTestId('me-skills');
    await within(list).findByText('A');
    expect(within(list).queryByText('D')).toBeNull();
    expect(within(list).getByTestId('me-skills-more').textContent).toBe('+2 more');
    fireEvent.click(within(list).getByTestId('me-skills-more'));
    expect(screen.getByTestId('skills-sheet')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(within(screen.getByTestId('me-skills')).getByRole('button', { name: m.manage }));
    expect(screen.getByTestId('skills-sheet')).toBeTruthy();
  });

  it('«+N» is in the screen\'s digits (Arabic)', async () => {
    localStorage.setItem('tec_locale', 'ar');
    db.skills = ['A', 'B', 'C', 'D'].map((n, i) => skill(`s${i}`, n));
    render(<LocaleProvider><Shell /></LocaleProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'أنا' }));
    expect((await screen.findByTestId('me-skills-more')).textContent).toBe('+١ أخرى');
  });

  it('my journey: the counts, and «Open my journey» opens the summaries sheet', async () => {
    onMe();
    await waitFor(() => expect(counts()).toBe('2 summaries · 1 conversation'));
    fireEvent.click(screen.getByRole('button', { name: m.openJourney }));
    const sheet = screen.getByTestId('journey-sheet');
    expect(await within(sheet).findByText('p0')).toBeTruthy();
    expect(within(sheet).queryByRole('tablist')).toBeNull();
  });

  it('Arabic: the journey counts in the screen\'s digits, each noun in its plural form', async () => {
    localStorage.setItem('tec_locale', 'ar');
    render(<LocaleProvider><Shell /></LocaleProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'أنا' }));
    await waitFor(() => expect(screen.getByTestId('journey-counts').textContent).toBe('٢ ملخص · ١ محادثة'));
  });
});

describe('the side menu (§4)', () => {
  it('☰ is in the header, with its open state; the menu holds New conversation, four items, conversations and the identity row', async () => {
    onMe();
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
    const menu = openMenu();
    expect(menuButton().getAttribute('aria-expanded')).toBe('true');
    expect(within(menu).getByTestId('menu-new').textContent).toContain('New conversation');
    expect(['journey', 'skills', 'privacy', 'pro'].map((k) => within(menu).getByTestId(`menu-item-${k}`).textContent))
      .toEqual([expect.stringContaining('My journey'), expect.stringContaining(en.life.skills.title), expect.stringContaining(mc.privacy), expect.stringContaining('Life Pro')]);
    await waitFor(() => expect(within(screen.getByTestId('menu-conversations')).getByText('a talk')).toBeTruthy());
    await waitFor(() => expect(within(menu).getByTestId('menu-identity').textContent).toContain('@sara'));
  });

  it('each item opens its sheet and closes the menu first — one dialog at a time', () => {
    onMe();
    for (const [item, sheet] of [['journey', 'journey-sheet'], ['skills', 'skills-sheet'], ['privacy', 'privacy-sheet'], ['pro', 'pro-sheet']] as const) {
      openMenu();
      fireEvent.click(screen.getByTestId(`menu-item-${item}`));
      expect(screen.queryByTestId('side-menu')).toBeNull();
      expect(screen.getByTestId(sheet)).toBeTruthy();
      expect(dialogs()).toBe(1);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(dialogs()).toBe(0);
    }
  });

  it('focus: ☰ → into the menu; an item → into its sheet; closing the sheet → back to ☰; closing the menu → back to ☰', () => {
    onMe();
    menuButton().focus();
    const menu = openMenu();
    expect(menu.contains(document.activeElement)).toBe(true);

    fireEvent.click(within(menu).getByTestId('menu-item-privacy'));
    const sheet = screen.getByTestId('privacy-sheet');
    expect(sheet.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('privacy-sheet')).toBeNull();
    expect(document.activeElement).toBe(menuButton());

    openMenu();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('side-menu')).toBeNull();
    expect(document.activeElement).toBe(menuButton());

    openMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.activeElement).toBe(menuButton());
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('Tab stays inside the open menu', () => {
    onMe();
    const menu = openMenu();
    const settings = within(menu).getByTestId('menu-settings');
    settings.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(menu.contains(document.activeElement)).toBe(true);
  });
});

describe('Settings: one destination (§5)', () => {
  it('«All settings» and ⚙️ open the same sheet', () => {
    onMe();
    fireEvent.click(screen.getByTestId('me-all-settings'));
    const fromMe = screen.getByTestId('settings-sheet');
    expect(within(fromMe).getByTestId('me-settings')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    openMenu();
    fireEvent.click(screen.getByTestId('menu-settings'));
    expect(screen.queryByTestId('side-menu')).toBeNull();
    expect(within(screen.getByTestId('settings-sheet')).getByTestId('me-settings')).toBeTruthy();
    expect(dialogs()).toBe(1);
  });

  it('in order: settings, admin readings, more, delete, log out — delete then log out, last', async () => {
    onMe();
    fireEvent.click(screen.getByTestId('me-all-settings'));
    const sheet = screen.getByTestId('settings-sheet');
    const del = within(sheet).getByTestId('me-delete');
    const logout = within(sheet).getByRole('button', { name: en.life.settings.logout });
    expect(del.nextElementSibling).toBe(logout);
    expect(logout.nextElementSibling).toBeNull();
    const ids = [...sheet.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid'))
      .filter((id) => ['me-settings', 'admin-readings', 'me-more', 'me-delete'].includes(id!));
    expect(ids).toEqual(['me-settings', 'admin-readings', 'me-more', 'me-delete']);
    // F1 (#155 rev. 5 §7.3): one admin request for a non-admin, and nothing drawn.
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith('/api/bff/life/admin/'))).toHaveLength(1));
    expect((within(sheet).getByTestId('admin-readings') as HTMLElement).hidden).toBe(true);
  });

  it('the language is saved through the existing preferences route', async () => {
    onMe();
    fireEvent.click(screen.getByTestId('me-all-settings'));
    fireEvent.change(within(screen.getByTestId('me-settings')).getByRole('combobox', { name: en.life.prefs.language }), { target: { value: 'ar' } });
    await waitFor(() => expect(calls.some((c) => c.url === '/api/bff/life/preferences' && c.method !== 'GET' && c.body.includes('"language":"ar"'))).toBe(true));
  });
});

describe('nothing is read before it is opened (§6)', () => {
  it('Me and the open menu read no consent, words or patterns, and no admin reading; the privacy sheet reads them', async () => {
    // Today, the first screen, has its own reads (its «your words return» card); what is counted here is
    // everything from the moment Me is opened.
    let from = 0;
    onMe(() => { from = calls.length; });
    await screen.findByText('Graphic design');
    openMenu();
    await waitFor(() => expect(within(screen.getByTestId('menu-conversations')).getByText('a talk')).toBeTruthy());
    const privacyish = () => calls.slice(from).filter((c) => /\/api\/bff\/life\/(consent|words|patterns)/.test(c.url) || c.url.startsWith('/api/bff/life/admin/'));
    expect(privacyish()).toEqual([]);
    expect(calls.slice(from).filter((c) => c.url === '/api/bff/life/preferences')).toEqual([]);
    fireEvent.click(screen.getByTestId('menu-item-privacy'));
    await waitFor(() => expect(reads('/api/bff/life/consent')).toBeGreaterThan(0));
    await waitFor(() => expect(calls.some((c) => /\/api\/bff\/life\/words/.test(c.url))).toBe(true));
    await waitFor(() => expect(calls.some((c) => /\/api\/bff\/life\/patterns/.test(c.url))).toBe(true));
  });

  it('the menu reads only the conversations — not the journey — when it opens', async () => {
    onMe();
    await waitFor(() => expect(counts()).toBe('2 summaries · 1 conversation'));
    const before = { j: reads('/api/bff/life/journey'), c: reads('/api/bff/life/conversations') };
    openMenu();
    await waitFor(() => expect(reads('/api/bff/life/conversations')).toBe(before.c + 1));
    expect(reads('/api/bff/life/journey')).toBe(before.j);
  });
});

describe('the privacy sheet over another tab', () => {
  it('closing it over Today makes Today read again — what it shows follows the switches as they are now', async () => {
    render(<Shell />);
    await waitFor(() => expect(reads('/api/bff/life/journey')).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 20));
    const before = reads('/api/bff/life/journey');
    openMenu();
    fireEvent.click(screen.getByTestId('menu-item-privacy'));
    await screen.findByRole('switch', { name: m.keepJourney });
    const opened = reads('/api/bff/life/journey');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(reads('/api/bff/life/journey')).toBeGreaterThan(opened));
    expect(opened).toBeGreaterThanOrEqual(before);
    expect(screen.getByTestId('today-coach')).toBeTruthy();
  });
});

describe('a deletion in the privacy sheet refreshes Me (§7, meVersion)', () => {
  const turnJourneyOff = async () => {
    fireEvent.click(await screen.findByRole('switch', { name: m.keepJourney }));
    const box = await screen.findByTestId('confirm-off-JOURNEY');
    await waitFor(() => expect(box.getAttribute('data-phase')).toBe('ready'));
    fireEvent.click(within(box).getByRole('button', { name: m.offDo }));
  };

  it('JOURNEY off, then the sheet closed: Me shows the new counts and no «I’m becoming…» — without a reload', async () => {
    onMe();
    await waitFor(() => expect(counts()).toBe('2 summaries · 1 conversation'));
    expect(await screen.findByText(/someone who plans first/)).toBeTruthy();
    openMenu();
    fireEvent.click(screen.getByTestId('menu-item-privacy'));
    await turnJourneyOff();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('privacy-sheet')).toBeNull();
    await waitFor(() => expect(counts()).toBe('0 summaries · 1 conversation'));
    await waitFor(() => expect(screen.queryByText(/someone who plans first/)).toBeNull());
  });

  it('a count read started before the deletion and answered after it never puts the old counts back', async () => {
    onMe(() => { hold = { url: '/api/bff/life/conversations', held: false }; });
    // Me's first count read is in flight: its journey half answered (2 summaries), its conversations half held.
    await waitFor(() => expect(hold!.held).toBe(true));
    expect(screen.getByTestId('journey-counts').getAttribute('aria-busy')).toBe('true');
    openMenu();
    fireEvent.click(screen.getByTestId('menu-item-privacy'));
    await turnJourneyOff();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(counts()).toBe('0 summaries · 1 conversation'));
    // Now the old read arrives — with the deleted summaries in it. It must change nothing.
    await act(async () => { hold!.release!(); await hold!.read; await new Promise<void>((r) => setTimeout(r, 0)); });
    expect(counts()).toBe('0 summaries · 1 conversation');
  });
});
