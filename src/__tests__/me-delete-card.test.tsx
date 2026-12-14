/**
 * «Delete my Life data», moved to the end of Me (owner review of 3 Dec 2026) exactly as it was in MePrivacy:
 * two taps on the same route; the second tap disarms after six seconds; off while it works; a failure is said.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import React from 'react';
import { MeDeleteCard } from '../app/app/redesign/me/MeDeleteCard';
import { en } from '@/lib/i18n/dictionaries/en';

const p = en.life.privacy;
let calls: { url: string; method: string }[];
let answer: () => Promise<Response>;

beforeEach(() => {
  calls = [];
  answer = async () => ({ ok: true, status: 200, json: async () => ({ success: true, data: { deleted: {} } }) } as Response);
  vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(u), method: init?.method ?? 'GET' });
    return answer();
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('MeDeleteCard', () => {
  it('two taps, the existing route', async () => {
    render(<MeDeleteCard />);
    expect(screen.getByText(p.deleteTitle)).toBeTruthy();
    expect(screen.getByText(p.deleteDesc)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: p.delete }));
    expect(calls).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: p.confirm }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/bff/life/data')?.method).toBe('DELETE'));
    expect(calls).toHaveLength(1);
  });

  it('the second tap disarms itself after six seconds', () => {
    vi.useFakeTimers();
    render(<MeDeleteCard />);
    fireEvent.click(screen.getByRole('button', { name: p.delete }));
    expect(screen.getByRole('button', { name: p.confirm })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(5999); });
    expect(screen.getByRole('button', { name: p.confirm })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByRole('button', { name: p.delete })).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('off while the server works; a failure is said and nothing reloads', async () => {
    let release!: (r: Response) => void;
    answer = () => new Promise<Response>((r) => { release = r; });
    render(<MeDeleteCard />);
    fireEvent.click(screen.getByRole('button', { name: p.delete }));
    fireEvent.click(screen.getByRole('button', { name: p.confirm }));
    const busy = await screen.findByRole('button', { name: p.deleting });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    release({ ok: false, status: 500, json: async () => ({ error: 'down' }) } as Response);
    expect((await screen.findByRole('alert')).textContent).toBe(p.failed);
  });
});
