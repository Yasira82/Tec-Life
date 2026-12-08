/**
 * The redesign's Me screen (Phase 1, owner 2026-11-28): who I am, my skills (managed in a sheet),
 * my journey (the existing drawer), privacy, subscription, settings, then help — reusing the
 * existing parts and routes.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import React from 'react';
import { MeView } from '../app/app/redesign/me/MeView';
import { meCopy } from '@/lib/life/me-copy';
import { en } from '@/lib/i18n/dictionaries/en';
import { LocaleProvider } from '@/lib/i18n';

vi.mock('@yasser172/tec-auth', () => ({ usePiAuth: () => ({ user: null, isAuthenticated: true, logout: vi.fn() }) }));

const m = meCopy('en');
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
let calls: { url: string; method: string; body: string }[];

beforeEach(() => {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET';
    calls.push({ url, method, body: typeof init?.body === 'string' ? init.body : '' });
    if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => ({ authenticated: true, user: { piUsername: 'sara' } }) } as Response;
    if (url === '/api/bff/life/skills') return ok({ skills: [
      { id: 's1', name: 'Graphic design', level: 'PRACTISING', source: 'SELF_DECLARED', created_at: '', updated_at: '' },
      { id: 's2', name: 'Writing', level: 'PROFICIENT', source: 'SELF_DECLARED', created_at: '', updated_at: '' },
    ] });
    if (url === '/api/bff/life/journey') return ok({ keeping: true, entries: [{ id: 'a' }, { id: 'b' }] });
    if (url === '/api/bff/life/conversations') return ok({ keeping: true, configured: true, conversations: [{ id: 'x' }] });
    if (url === '/api/bff/life/consent') return ok({ consent: [{ category: 'JOURNEY', granted: true }] });
    if (url === '/api/bff/life/preferences') return ok({ preferences: {} });
    if (url === '/api/bff/life/self') return ok({ keeping: true, statement: null });
    if (url === '/api/bff/life/intent') return ok({ intent: null });
    if (url.startsWith('/api/bff/life/admin/')) return { ok: false, status: 403, json: async () => ({}) } as Response;
    return ok({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Me', () => {
  it('«Delete my Life data» is the last thing before «Log out»; the admin readings show nothing to a non-admin', async () => {
    render(<MeView isPro={false} daysRemaining={null} onOpenJourney={vi.fn()} />);
    await screen.findByText('Graphic design');
    const del = screen.getByTestId('me-delete');
    const logout = screen.getByRole('button', { name: en.life.settings.logout });
    expect(del.nextElementSibling).toBe(logout);
    expect(within(del).getByRole('button', { name: en.life.privacy.delete })).toBeTruthy();
    // F1 (#155 rev. 5 §7.3): one admin request for a non-admin, not three.
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith('/api/bff/life/admin/'))).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(calls.filter((c) => c.url.startsWith('/api/bff/life/admin/'))).toHaveLength(1);
    expect((screen.getByTestId('admin-readings') as HTMLElement).hidden).toBe(true);
    expect(screen.queryByText(m.adminReadings)).toBeNull();
  });

  it('Arabic: the journey counts in the screen\'s digits, each noun in its plural form', async () => {
    localStorage.setItem('tec_locale', 'ar');
    try {
      render(<LocaleProvider><MeView isPro={false} daysRemaining={null} onOpenJourney={vi.fn()} /></LocaleProvider>);
      await waitFor(() => expect(screen.getByTestId('journey-counts').textContent).toBe('٢ ملخص · ١ محادثة'));
    } finally { localStorage.clear(); }
  });

  it('in order: identity, skills, journey, budget, privacy, words, settings (budget added by A1; «your words return» by B2, its own section after privacy)', async () => {
    render(<MeView isPro={false} daysRemaining={null} onOpenJourney={vi.fn()} />);
    await screen.findByText('Graphic design');
    const ids = [...document.querySelectorAll('[data-testid^="me-"]')].map((e) => e.getAttribute('data-testid'));
    expect(ids).toEqual(['me-identity', 'me-skills', 'me-journey', 'me-budget', 'me-privacy', 'me-words', 'me-patterns', 'me-settings', 'me-more', 'me-delete']);   // C2: beside «your words return»; deletion last (3 Dec)
    await waitFor(() => expect(screen.getByTestId('me-identity').textContent).toContain('@sara'));
  });

  it('skills: one line each with the ladder; Manage opens the existing editor in a sheet', async () => {
    render(<MeView isPro={false} daysRemaining={null} onOpenJourney={vi.fn()} />);
    const skills = screen.getByTestId('me-skills');
    expect(await within(skills).findByText('Graphic design')).toBeTruthy();
    expect(within(skills).getByText(en.life.skills.levels.practising)).toBeTruthy();
    fireEvent.click(within(skills).getByRole('button', { name: m.manage }));
    expect(screen.getByTestId('skills-sheet')).toBeTruthy();
  });

  it('my journey: what is kept, and the button opens the existing drawer', async () => {
    const open = vi.fn();
    render(<MeView isPro={false} daysRemaining={null} onOpenJourney={open} />);
    await waitFor(() => expect(screen.getByTestId('me-journey').textContent).toContain('2 summaries · 1 conversation'));
    fireEvent.click(screen.getByRole('button', { name: m.openJourney }));
    expect(open).toHaveBeenCalledOnce();
  });

  it('settings: the language is saved through the existing preferences route', async () => {
    render(<MeView isPro={false} daysRemaining={null} onOpenJourney={vi.fn()} />);
    const settings = screen.getByTestId('me-settings');
    fireEvent.change(within(settings).getByRole('combobox', { name: en.life.prefs.language }), { target: { value: 'ar' } });
    await waitFor(() => expect(calls.some((c) => c.url === '/api/bff/life/preferences' && c.method !== 'GET' && c.body.includes('"language":"ar"'))).toBe(true));
  });
});
