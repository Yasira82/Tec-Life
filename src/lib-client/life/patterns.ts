// C2 · Life Patterns — the browser side (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §3.2). Every call goes to Life's own
// BFF with the session cookie; the owner is the session. Nothing here keeps a copy of anything.
import { parsePatternDays, type PatternDaysResponse } from '@/lib/life/patterns';

export type DaysRead =
  | { kind: 'ok'; data: PatternDaysResponse }
  | { kind: 'off' }            // 403 { code: "DISCOVERIES_OFF" } exactly
  | { kind: 'journey_off' }    // 403 { code: "JOURNEY_OFF" } exactly
  | { kind: 'unknown' };       // anything else: another refusal, 401, 5xx, a network error, a broken body

/** The two refusals are read only when the body is EXACTLY { code } with one of the two codes (§3.2). */
export function refusalOf(status: number, body: unknown): 'off' | 'journey_off' | null {
  if (status !== 403 || !body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  const code = (body as { code?: unknown }).code;
  if (keys.length !== 1 || keys[0] !== 'code') return null;
  return code === 'DISCOVERIES_OFF' ? 'off' : code === 'JOURNEY_OFF' ? 'journey_off' : null;
}

export async function readPatternDays(): Promise<DaysRead> {
  try {
    const res = await fetch('/api/bff/life/patterns/days', { credentials: 'include', cache: 'no-store' });
    const body = await res.json().catch(() => null);
    const refused = refusalOf(res.status, body);
    if (refused) return { kind: refused };
    if (res.status !== 200) return { kind: 'unknown' };
    const data = parsePatternDays((body as { data?: unknown } | null)?.data);
    return data ? { kind: 'ok', data } : { kind: 'unknown' };
  } catch { return { kind: 'unknown' }; }
}

/** The switch's state. null = could not be read (the switch is not drawn — never a guess). */
export async function readPatternsSettings(): Promise<{ granted: boolean } | null> {
  try {
    const res = await fetch('/api/bff/life/patterns/settings', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const g = ((await res.json()) as { data?: { granted?: unknown } })?.data?.granted;
    return typeof g === 'boolean' ? { granted: g } : null;
  } catch { return null; }
}

/** Turning it on or off is the consent itself, written through /consent (audited there). */
export async function setDiscoveries(on: boolean): Promise<boolean> {
  try {
    const res = await fetch('/api/bff/life/consent', {
      method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consent: { DISCOVERIES: on } }),
    });
    return res.ok;
  } catch { return false; }
}
