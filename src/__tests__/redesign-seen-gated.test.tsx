/**
 * D-T1-1 (docs/T1_DOOR_DESIGN.md §4): F3's count runs only once the app has opened. RedesignSeenToday sits inside
 * the real SignInGate here, and the test watches the requests themselves: a visitor at the door (or while the
 * session is still unknown) sends no r_seen; a signed-in person sends one.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';

let me   = { username: null as string | null, authenticated: false, loading: false, reason: 'no_token' as string | null };
let auth = { isAuthenticated: false, isLoading: false, user: null };
vi.mock('@/lib-client/hooks/useMe', () => ({ useMe: () => me }));
vi.mock('@yasser172/tec-auth', () => ({ usePiAuth: () => auth, ssoRedirect: vi.fn() }));
vi.mock('@/lib/pi/self-sign-in', () => ({ selfSignIn: vi.fn() }));
vi.mock('@/lib/i18n', async () => {
  const { DICTIONARIES } = await import('@/lib/i18n/dictionaries');
  return { useTranslation: () => ({ t: DICTIONARIES.en, locale: 'en' }) };
});

import { SignInGate } from '../app/app/components/SignInGate';
import { RedesignSeenToday } from '../app/app/redesign/NewApp';

let fetchMock: ReturnType<typeof vi.fn>;
const flush = () => new Promise((r) => setTimeout(r, 0));
const countRequests = () => fetchMock.mock.calls.filter(([u, init]) =>
  String(u).endsWith('/api/bff/life/session/count') && String((init as RequestInit | undefined)?.body ?? '').includes('r_seen'));

beforeEach(() => {
  localStorage.clear();
  me   = { username: null, authenticated: false, loading: false, reason: 'no_token' };
  auth = { isAuthenticated: false, isLoading: false, user: null };
  fetchMock = vi.fn(async () => ({ ok: true, status: 200 }) as Response);
  vi.stubGlobal('fetch', fetchMock);
  // Web Locks as a browser has them (without them F3 sends nothing at all, which would hide what this tests).
  let queue: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('navigator', { ...navigator, locks: { request: (_n: string, cb: () => unknown) => (queue = queue.then(cb)) } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('F3 counts only behind the door (D-T1-1)', () => {
  it('a signed-out visitor at the door sends no r_seen', async () => {
    render(<SignInGate><RedesignSeenToday /></SignInGate>);
    await flush(); await flush();
    expect(countRequests()).toHaveLength(0);
  });

  it('while the session is still unknown, no r_seen', async () => {
    me = { ...me, loading: true };
    render(<SignInGate><RedesignSeenToday /></SignInGate>);
    await flush(); await flush();
    expect(countRequests()).toHaveLength(0);
  });

  it('a signed-in person sends one r_seen, under F3\'s rules', async () => {
    me = { ...me, authenticated: true, username: 'alice', reason: null };
    render(<SignInGate><RedesignSeenToday /></SignInGate>);
    await flush(); await flush();
    expect(countRequests()).toHaveLength(1);
    expect(localStorage.getItem('life_r_seen_day')).toBe(new Date().toISOString().slice(0, 10));
  });

  it('signed in, a second mount the same day sends nothing more', async () => {
    me = { ...me, authenticated: true, username: 'alice', reason: null };
    render(<SignInGate><RedesignSeenToday /></SignInGate>);
    await flush(); await flush();
    cleanup();
    render(<SignInGate><RedesignSeenToday /></SignInGate>);
    await flush(); await flush();
    expect(countRequests()).toHaveLength(1);
  });
});
