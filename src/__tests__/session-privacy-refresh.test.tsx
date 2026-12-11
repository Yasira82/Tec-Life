/**
 * A conversation in progress when the privacy sheet closes (review of #171): the sheet can be opened from ☰
 * in the middle of a conversation, so the session reads its journey and its full-conversation setting again
 * (`privacyVersion`) — without losing the words on the screen.
 *   - turned off → the next reply is not saved as a full conversation, and the memory strip is gone;
 *   - a read started before the change and answered after it never turns saving back on;
 *   - a re-read that fails counts as OFF (P6): nothing is saved on a guess.
 * The last test renders the real shell: the privacy sheet, closed over a conversation, reaches the session.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
import React from 'react';
import { ProblemSession, type Resume } from '../app/app/components/ProblemSession';
import { Shell } from '../app/app/redesign/NewApp';
import { sessionCopy } from '@/lib/life/session-copy';
import { meCopy } from '@/lib/life/me-copy';

vi.mock('@yasser172/tec-auth', () => ({ usePiAuth: () => ({ user: null, isAuthenticated: true, logout: vi.fn() }) }));

const s = sessionCopy('en');
const m = meCopy('en');
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const entry = { id: 'e1', problem: 'p', understanding: 'u', step: null, step_outcome: 'DONE', created_at: '2026-12-01T10:00:00.000Z' };
const RESUME: Resume = { id: 'conv-1', messages: [{ role: 'assistant', content: 'Welcome back.' }, { role: 'user', content: 'My words, kept on the screen' }] };

let db: { journey: boolean; convs: boolean };
let convsDown: boolean;
let calls: { url: string; method: string }[];
let hold: { held: boolean; release?: () => void; read?: Promise<void> } | null;

beforeEach(() => {
  db = { journey: true, convs: true }; convsDown = false; calls = []; hold = null;
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET';
    calls.push({ url, method });
    const listing = () => ok({ keeping: db.convs, configured: true, conversations: [] });
    if (url === '/api/bff/life/conversations' && method === 'GET') {
      if (hold && !hold.held) {
        // Answered with the setting as it was when asked (ON), but only when released.
        hold.held = true;
        const a = listing();
        let bodyRead!: () => void;
        hold.read = new Promise<void>((r) => { bodyRead = r; });
        const signalled = { ...a, json: async () => { const b = await a.json(); bodyRead(); return b; } } as Response;
        return new Promise<Response>((r) => { hold!.release = () => r(signalled); });
      }
      if (convsDown) return { ok: false, status: 502, json: async () => ({}) } as Response;
      return listing();
    }
    if (url === '/api/bff/life/journey' && method === 'GET') return ok({ keeping: db.journey, entries: db.journey ? [entry] : [] });
    if (url === '/api/bff/life/talk') return ok({ reply: 'A reply from Life.' });
    if (url === '/api/bff/life/consent' && method === 'PUT') {
      const asked = JSON.parse(String(init?.body)).consent as Record<string, boolean>;
      if (asked.CONVERSATIONS === false) db.convs = false;
      if (asked.JOURNEY === false) db.journey = false;
      return ok({ consent: [{ category: 'JOURNEY', granted: db.journey }, { category: 'CONVERSATIONS', granted: db.convs }] });
    }
    if (url === '/api/bff/life/consent') return ok({ consent: [{ category: 'JOURNEY', granted: db.journey }, { category: 'CONVERSATIONS', granted: db.convs }] });
    if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => ({ authenticated: true, user: { piUsername: 'sara' } }) } as Response;
    if (url.startsWith('/api/bff/life/admin/')) return { ok: false, status: 403, json: async () => ({}) } as Response;
    return ok({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const saves = () => calls.filter((c) => c.url === '/api/bff/life/conversations/conv-1' && c.method === 'PUT').length;
const say = async (text: string) => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: s.send }));
  await waitFor(() => expect(screen.getAllByText('A reply from Life.').length).toBeGreaterThan(0));
};
const session = (v: number) => <ProblemSession onClose={vi.fn()} resume={RESUME} onMenu={vi.fn()} menuInHeader privacyVersion={v} />;

describe('a conversation in progress when privacy changes', () => {
  it('turned off, then re-read: the words stay, the next reply is not saved, and the memory strip is gone', async () => {
    const { rerender } = render(session(0));
    expect(await screen.findByText(s.memStrip)).toBeTruthy();
    await say('first');
    await waitFor(() => expect(saves()).toBe(1));                       // ON: saved

    db = { journey: false, convs: false };
    rerender(session(1));
    await waitFor(() => expect(screen.queryByText(s.memStrip)).toBeNull());
    expect(screen.getByText('My words, kept on the screen')).toBeTruthy();
    expect(screen.getByText('first')).toBeTruthy();
    await say('second');
    await new Promise((r) => setTimeout(r, 20));
    expect(saves()).toBe(1);                                            // OFF: not saved again
  });

  it('a read started before the change and answered after it never turns saving back on', async () => {
    hold = { held: false };
    const { rerender } = render(session(0));
    await waitFor(() => expect(hold!.held).toBe(true));                 // the first read (ON) is in flight
    db.convs = false;
    rerender(session(1));                                               // the re-read answers OFF first
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/bff/life/conversations').length).toBe(2));
    await act(async () => { hold!.release!(); await hold!.read; await new Promise<void>((r) => setTimeout(r, 0)); });
    await say('after');
    await new Promise((r) => setTimeout(r, 20));
    expect(saves()).toBe(0);
  });

  it('a re-read that fails counts as OFF — nothing is saved on a guess', async () => {
    const { rerender } = render(session(0));
    await say('first');
    await waitFor(() => expect(saves()).toBe(1));
    convsDown = true;
    rerender(session(1));
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/bff/life/conversations').length).toBe(2));
    await new Promise((r) => setTimeout(r, 0));
    await say('second');
    await new Promise((r) => setTimeout(r, 20));
    expect(saves()).toBe(1);
  });

  it('the first read keeps its old behaviour: a read that fails does not switch off a kept conversation being continued', async () => {
    convsDown = true;
    render(session(0));
    await say('first');
    await waitFor(() => expect(saves()).toBe(1));
  });
});

describe('the real shell: the privacy sheet closed over a conversation reaches it', () => {
  it('full conversations turned off in the sheet → the open conversation says nothing is saved, and it is still open', async () => {
    render(<Shell />);
    fireEvent.click(within(await screen.findByTestId('today-coach')).getAllByRole('button')[0]!);
    expect(await screen.findByText(s.fullOn)).toBeTruthy();
    fireEvent.click(screen.getByTestId('menu-button'));
    fireEvent.click(screen.getByTestId('menu-item-privacy'));
    fireEvent.click(await screen.findByRole('switch', { name: m.keepConvs }));
    const box = await screen.findByTestId('confirm-off-CONVERSATIONS');
    await waitFor(() => expect(box.getAttribute('data-phase')).toBe('ready'));
    fireEvent.click(within(box).getByRole('button', { name: m.offDo }));
    await waitFor(() => expect(screen.queryByTestId('confirm-off-CONVERSATIONS')).toBeNull());
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(await screen.findByText(s.introNothingSaved)).toBeTruthy();
    expect(screen.queryByText(s.fullOn)).toBeNull();
    expect(screen.getByText(s.introTitle)).toBeTruthy();                // the same conversation, not a new screen
  });
});
