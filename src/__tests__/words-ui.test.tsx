/**
 * B2 «your words return» on the screens (docs/B2_WORDS_RETURN_DESIGN.md §4, rev. 5, approved 30 Nov 2026):
 * Me's section of its own (switch, kinds, reset) and Today's one sentence under the step.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { TodayView } from '../app/app/redesign/today/TodayView';
import { MeWords } from '../app/app/redesign/me/MeWords';
import { wordsCopy, kindName, WORDS_COPY_LOCALES } from '@/lib/life/words-copy';
import { meCopy } from '@/lib/life/me-copy';
import { localDayKey, shiftDay } from '@/lib/life/step-week';
import { MEMORY_KINDS } from '@/lib-client/life/words';

const w = wordsCopy('en');
const TODAY = localDayKey();
const iso = (day: string) => new Date(`${day}T10:00:00`).toISOString();
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => ({ success: true, data }) } as Response);
const fail = () => ({ ok: false, status: 502, json: async () => ({ error: 'down' }) } as Response);

const SENTENCE = '  a walk  after lunch ';
const ENTRY = { id: 'e1', problem: 'p', understanding: 'u', step: 'Walk ten minutes', step_outcome: null, created_at: iso(shiftDay(TODAY, -3)),
  days: [{ day: TODAY, answer: 'NOT_YET' }], helped: SENTENCE, tried: null, triggers: 'coffee', reason: null, practice: null, words: null };

let settings: () => Response | Promise<Response>; let answers: () => Response | Promise<Response>; let journey: () => Response;
let put: (url: string, body: unknown) => Response;
let calls: { url: string; method: string; body: unknown }[];
beforeEach(() => {
  calls = [];
  settings = () => ok({ granted: true, kinds: ['HELPED'], hidden: [] });
  answers = () => ok({ keeping: true, answers: [] });
  journey = () => ok({ keeping: true, entries: [ENTRY] });
  // Like the server: a hide or an answer is kept, so the next read returns it.
  put = (url, body) => {
    const b = body as { entry_id?: string; kind: string; answer?: string; local_day: string };
    if (url === '/api/bff/life/words/hidden') {
      const prev = settings;
      settings = async () => { const d = (await (await prev()).json()).data; return ok({ ...d, hidden: [...d.hidden, { entry_id: b.entry_id, kind: b.kind, local_day: b.local_day, created_at: new Date().toISOString() }] }); };
    }
    if (url.endsWith('/memory-answer')) {
      const prev = answers;
      answers = async () => { const d = (await (await prev()).json()).data; return ok({ ...d, answers: [...d.answers, { entry_id: 'e1', kind: b.kind, answer: b.answer, local_day: b.local_day, updated_at: new Date().toISOString() }] }); };
    }
    return ok({});
  };
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u).split('?')[0]!; const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body });
    if (method !== 'GET') return put(url, body);
    if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => ({ authenticated: true, user: { piUsername: 'sara' } }) } as Response;
    if (url === '/api/bff/life/journey') return journey();
    if (url === '/api/bff/life/words/settings') return settings();
    if (url === '/api/bff/life/memory/answers') return answers();
    if (url === '/api/bff/life/goals') return ok({ goals: [] });
    if (url === '/api/bff/life/conversations') return ok({ keeping: false, configured: true, conversations: [] });
    return ok({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const today = () => render(<TodayView onTalk={vi.fn()} onContinue={vi.fn()} onGoals={vi.fn()} onMenu={vi.fn()} onJourney={vi.fn()} />);
const writes = () => calls.filter((c) => c.method !== 'GET');

describe('Today — one sentence under a stuck step', () => {
  it('shows the sentence verbatim, with its kind', async () => {
    today();
    const text = await screen.findByTestId('today-words-text');
    expect(text.textContent).toBe(SENTENCE);
    expect(text.getAttribute('translate')).toBe('no');
    expect(screen.getByTestId('today-words').textContent).toContain(kindName('en', 'HELPED'));
  });

  it('hide → PUT with the phone\'s day; the card goes and NO other sentence replaces it', async () => {
    settings = () => ok({ granted: true, kinds: ['HELPED', 'TRIGGERS'], hidden: [] });
    today();
    await screen.findByTestId('today-words-text');
    fireEvent.click(screen.getByTestId('today-words-hide'));
    await waitFor(() => expect(screen.queryByTestId('today-words')).toBeNull());
    const shown = writes().find((c) => c.url === '/api/bff/life/words/hidden')!;
    expect(shown.body).toMatchObject({ entry_id: 'e1', local_day: TODAY });
    // A fresh screen reads the server's state (the mark, with today's day): still nothing — no substitute today.
    cleanup(); today();
    await screen.findByTestId('today-step');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('today-words')).toBeNull();
  });

  it('the day sent is the day AT THE TAP: a screen left open across midnight sends the new day (owner review of #148)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 10, 30, 23, 59, 30));                         // 23:59:30 on 30 Nov, the phone's clock
      journey = () => ok({ keeping: true, entries: [{ ...ENTRY, days: [{ day: '2026-11-30', answer: 'NOT_YET' }] }] });
      today();
      await screen.findByTestId('today-words-text');
      vi.setSystemTime(new Date(2026, 11, 1, 0, 0, 30));                            // the person taps after midnight
      fireEvent.click(screen.getByTestId('today-words-hide'));
      await waitFor(() => expect(writes().find((c) => c.url === '/api/bff/life/words/hidden')).toBeTruthy());
      expect(writes().find((c) => c.url === '/api/bff/life/words/hidden')!.body).toMatchObject({ local_day: '2026-12-01' });
    } finally { vi.useRealTimers(); }
  });

  it('«no longer useful» → PUT with the day; the card goes', async () => {
    today();
    await screen.findByTestId('today-words-text');
    fireEvent.click(screen.getByTestId('today-words-NO_LONGER_USEFUL'));
    await waitFor(() => expect(screen.queryByTestId('today-words')).toBeNull());
    expect(writes().find((c) => c.url === '/api/bff/life/journey/e1/memory-answer')!.body).toEqual({ kind: 'HELPED', answer: 'NO_LONGER_USEFUL', local_day: TODAY });
  });

  it('a failed save changes nothing on screen and says so', async () => {
    put = () => fail();
    today();
    await screen.findByTestId('today-words-text');
    fireEvent.click(screen.getByTestId('today-words-hide'));
    expect(await screen.findByText(w.failed)).toBeTruthy();
    expect(screen.getByTestId('today-words-text').textContent).toBe(SENTENCE);
  });

  it.each([
    ['the settings could not be read', () => { settings = () => fail(); }],
    ['the answers could not be read', () => { answers = () => fail(); }],
    ['it is off', () => { settings = () => ok({ granted: false, kinds: [], hidden: [] }); }],
    ['the step is not stuck', () => { journey = () => ok({ keeping: true, entries: [{ ...ENTRY, days: [{ day: TODAY, answer: 'DONE' }] }] }); }],
    ['the journey is not kept', () => { journey = () => ok({ keeping: false, entries: [] }); }],
  ])('nothing when %s', async (_n, set) => {
    set();
    today();
    await screen.findByTestId('today-step');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('today-words')).toBeNull();
  });
});

describe('Me — «your words return», its own section', () => {
  it('off: only the switch; turning it on is the consent write; none of the six kinds is checked (D5)', async () => {
    settings = () => ok({ granted: false, kinds: [], hidden: [] });
    render(<MeWords />);
    const sw = await screen.findByRole('switch', { name: w.title });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByTestId('words-kind-HELPED')).toBeNull();
    settings = () => ok({ granted: true, kinds: [], hidden: [] });
    fireEvent.click(sw);
    await screen.findByTestId('words-kind-HELPED');
    expect(writes()[0]).toMatchObject({ url: '/api/bff/life/consent', method: 'PUT', body: { consent: { WORDS_RETURN: true } } });
    for (const k of MEMORY_KINDS) expect((screen.getByTestId(`words-kind-${k}`) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByTestId('words-none-chosen')).toBeTruthy();
  });

  it('choosing a kind sends the list in the canonical order', async () => {
    settings = () => ok({ granted: true, kinds: ['WORDS'], hidden: [] });
    render(<MeWords />);
    fireEvent.click(await screen.findByTestId('words-kind-HELPED'));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ url: '/api/bff/life/words/settings', method: 'PUT', body: { kinds: ['HELPED', 'WORDS'] } });
  });

  it('turning it off asks first, then writes the consent off', async () => {
    render(<MeWords />);
    fireEvent.click(await screen.findByRole('switch', { name: w.title }));
    expect(await screen.findByTestId('words-confirm-off')).toBeTruthy();
    expect(writes()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: w.offDo }));
    await waitFor(() => expect(writes()[0]).toMatchObject({ url: '/api/bff/life/consent', body: { consent: { WORDS_RETURN: false } } }));
  });

  it('the reset: a count, never the sentences; asks first; POST with no kinds; a failure says nothing changed', async () => {
    settings = () => ok({ granted: true, kinds: ['HELPED'], hidden: [{ entry_id: 'e1', kind: 'HELPED', local_day: TODAY, created_at: 'x' }] });
    answers = () => ok({ keeping: true, answers: [{ entry_id: 'e2', kind: 'HELPED', answer: 'NO_LONGER_USEFUL', local_day: TODAY, updated_at: 'x' }] });
    render(<MeWords />);
    const box = await screen.findByTestId('words-hidden');
    expect(box.textContent).toContain('2');
    expect(box.textContent).not.toContain(SENTENCE.trim());
    fireEvent.click(screen.getByRole('button', { name: w.resetAll }));
    expect(await screen.findByTestId('words-confirm-reset')).toBeTruthy();
    put = () => fail();
    fireEvent.click(screen.getByRole('button', { name: w.resetDo }));
    expect(await screen.findByTestId('words-reset-failed')).toBeTruthy();
    const reset = writes().find((c) => c.url === '/api/bff/life/words/reset')!;
    expect(reset.method).toBe('POST');
    expect(reset.body).toEqual({});
  });

  it('a read that fails says so, with a retry — no switch drawn', async () => {
    settings = () => fail();
    render(<MeWords />);
    expect(await screen.findByText(meCopy('en').loadFailed)).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('with the journey not kept, it says it needs the journey switch, by that switch\'s own name', async () => {
    answers = () => ok({ keeping: false, answers: [] });
    render(<MeWords />);
    expect((await screen.findByTestId('words-needs-journey')).textContent).toContain(meCopy('en').keepJourney);
  });
});

describe('the words in twelve languages', () => {
  it('every language has every string, with its placeholders', () => {
    expect(WORDS_COPY_LOCALES.sort()).toEqual(['ar', 'en', 'es', 'fr', 'hi', 'id', 'ko', 'pt', 'ru', 'tr', 'vi', 'zh']);
    for (const l of WORDS_COPY_LOCALES) {
      const c = wordsCopy(l);
      for (const [key, v] of Object.entries(c)) expect({ l, key, ok: typeof v === 'string' && v.length > 0 }).toEqual({ l, key, ok: true });
      expect(c.hidden).toContain('{n}'); expect(c.from).toContain('{d}'); expect(c.needsJourney).toContain('{k}');
      for (const k of MEMORY_KINDS) expect(kindName(l, k).length).toBeGreaterThan(0);
    }
  });
});
