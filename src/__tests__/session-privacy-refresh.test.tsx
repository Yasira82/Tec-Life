/**
 * A conversation in progress when the privacy sheet closes (review of #171): the sheet can be opened from ☰
 * in the middle of a conversation, so the session reads its journey and its full-conversation setting again
 * (`privacyVersion`) — without losing the words on the screen.
 *   - turned off → the next reply is not saved as a full conversation, and the memory strip is gone;
 *   - a read started before the change and answered after it never turns saving back on;
 *   - a re-read that fails counts as OFF (P6): nothing is saved on a guess;
 *   - a reply sent BEFORE the change and answered AFTER it is not saved (review of #171 round 2): saving is
 *     decided when it happens, closes as soon as the re-read starts, and only the re-read's ON reopens it.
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
/** A reply from Life held back until released: the person changes privacy while it is on its way. */
let talkHold: { held: boolean; release?: () => void } | null;
/** The re-read of the setting held back until released (any GET after the first). */
let rereadHold: { held: boolean; release?: () => void } | null;
let convGets: number;

beforeEach(() => {
  db = { journey: true, convs: true }; convsDown = false; calls = []; hold = null; talkHold = null; rereadHold = null; convGets = 0;
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET';
    calls.push({ url, method });
    const listing = () => ok({ keeping: db.convs, configured: true, conversations: [] });
    if (url === '/api/bff/life/conversations' && method === 'GET') {
      convGets++;
      if (rereadHold && !rereadHold.held && convGets > 1) {
        rereadHold.held = true;
        return new Promise<Response>((r) => { rereadHold!.release = () => r(listing()); });
      }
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
    if (url === '/api/bff/life/talk') {
      if (talkHold && !talkHold.held) {
        talkHold.held = true;
        return new Promise<Response>((r) => { talkHold!.release = () => r(ok({ reply: 'A reply from Life.' })); });
      }
      return ok({ reply: 'A reply from Life.' });
    }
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

describe('a reply on its way while privacy changes (review of #171 round 2)', () => {
  const sendHeld = async (text: string) => {
    talkHold = { held: false };
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    await waitFor(() => expect(talkHold!.held).toBe(true));
  };
  const arrive = async () => {
    await act(async () => { talkHold!.release!(); await new Promise<void>((r) => setTimeout(r, 0)); });
    await screen.findByText('A reply from Life.');
    await new Promise((r) => setTimeout(r, 20));
  };

  it('sent while ON, withdrawn (and re-read) before the answer came: the answer is shown and NOT saved', async () => {
    const { rerender } = render(session(0));
    await waitFor(() => expect(convGets).toBe(1));
    await sendHeld('sent while on');
    db.convs = false;
    rerender(session(1));
    await waitFor(() => expect(convGets).toBe(2));
    await new Promise((r) => setTimeout(r, 0));
    await arrive();
    expect(saves()).toBe(0);
  });

  it('the answer arrives while the re-read is still out: not saved then; the re-read says OFF → never saved', async () => {
    const { rerender } = render(session(0));
    await waitFor(() => expect(convGets).toBe(1));
    await sendHeld('sent while on');
    rereadHold = { held: false };
    db.convs = false;
    rerender(session(1));
    await waitFor(() => expect(rereadHold!.held).toBe(true));
    await arrive();
    expect(saves()).toBe(0);                                            // closed at once, before any answer
    await act(async () => { rereadHold!.release!(); await new Promise<void>((r) => setTimeout(r, 0)); });
    await new Promise((r) => setTimeout(r, 20));
    expect(saves()).toBe(0);
  });

  it('the same, but the re-read says ON (nothing changed): what was held back is saved once — nothing lost', async () => {
    const { rerender } = render(session(0));
    await waitFor(() => expect(convGets).toBe(1));
    await sendHeld('sent while on');
    rereadHold = { held: false };
    rerender(session(1));
    await waitFor(() => expect(rereadHold!.held).toBe(true));
    await arrive();
    expect(saves()).toBe(0);
    await act(async () => { rereadHold!.release!(); await new Promise<void>((r) => setTimeout(r, 0)); });
    await waitFor(() => expect(saves()).toBe(1));
    const put = vi.mocked(fetch).mock.calls.find(([u, i]) => String(u) === '/api/bff/life/conversations/conv-1' && i?.method === 'PUT')!;
    const sent = JSON.parse(String(put[1]!.body)).messages as { content: string }[];
    expect(sent.map((t) => t.content).slice(-2)).toEqual(['sent while on', 'A reply from Life.']);
    await new Promise((r) => setTimeout(r, 20));
    expect(saves()).toBe(1);
  });

  it('the reply and the ON answer land in the same tick, before React renders: the catch-up save still carries the reply (review of #171 round 3)', async () => {
    const { rerender } = render(session(0));
    await waitFor(() => expect(convGets).toBe(1));
    await sendHeld('sent while on');
    rereadHold = { held: false };
    rerender(session(1));
    await waitFor(() => expect(rereadHold!.held).toBe(true));
    // Both answers inside ONE act with only microtasks between them: React has not rendered the reply yet
    // when the re-read's callback runs, so anything read from a render-time copy of the turns is old.
    await act(async () => {
      talkHold!.release!();
      for (let i = 0; i < 20; i++) await Promise.resolve();
      rereadHold!.release!();
      for (let i = 0; i < 20; i++) await Promise.resolve();
    });
    await waitFor(() => expect(saves()).toBe(1));
    const put = vi.mocked(fetch).mock.calls.find(([u, i]) => String(u) === '/api/bff/life/conversations/conv-1' && i?.method === 'PUT')!;
    const sent = JSON.parse(String(put[1]!.body)).messages as { content: string }[];
    expect(sent.map((t) => t.content).slice(-2)).toEqual(['sent while on', 'A reply from Life.']);
  });

  it('the old journey is hidden while it is read again', async () => {
    const { rerender } = render(session(0));
    expect(await screen.findByText(s.memStrip)).toBeTruthy();
    let releaseJourney!: () => void;
    const base = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (u, init) => {
      if (String(u) === '/api/bff/life/journey' && (init?.method ?? 'GET') === 'GET')
        return new Promise<Response>((r) => { releaseJourney = () => r(ok({ keeping: true, entries: [entry] })); });
      return base(u, init);
    });
    rerender(session(1));
    await waitFor(() => expect(screen.queryByText(s.memStrip)).toBeNull());   // withdrawn or not, not shown on a guess
    await act(async () => { releaseJourney(); await new Promise<void>((r) => setTimeout(r, 0)); });
    expect(await screen.findByText(s.memStrip)).toBeTruthy();                 // still kept: back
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
