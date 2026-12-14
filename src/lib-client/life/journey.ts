import { localDayKey } from '@/lib/life/step-week';
// Life memory v1 — the browser side of "My journey" (owner, 2026-10-17).
//
// A journey entry is a summary the person read, edited and confirmed at the end of
// a conversation — never the conversation. Every call goes to Life's own BFF with
// the session cookie; the owner is the session, never a field sent from here.
export type JourneyOutcome = 'DONE' | 'PARTLY' | 'NOT_YET';

export type MeasureKind = 'NUMBER' | 'RATING_1_5';
export type MeasurePeriod = 'DAY' | 'WEEK' | 'MONTH';
export type FollowupStatus = 'MEASURED' | 'UNKNOWN' | 'NOT_MEASURED';

export interface JourneyEntry {
  id: string;
  problem: string;
  understanding: string;
  step: string | null;
  step_outcome: JourneyOutcome | null;
  created_at: string;
  /** The daily follow-up on the step (owner, 2026-10-30): the last two weeks of answers, oldest first. */
  days?: { day: string; answer: JourneyOutcome }[];
  // "Before and after" v1 (owner, 2026-10-18) — all absent/null unless the person recorded one.
  measure_kind?: MeasureKind | null;
  measure_label?: string | null;
  measure_period?: MeasurePeriod | null;
  baseline_value?: number | null;
  baseline_at?: string | null;
  followup_value?: number | null;
  followup_at?: string | null;
  followup_status?: FollowupStatus | null;
  // Personal memory (owner, 2026-10-23) — confirmed by the person; Life coaches from it.
  tried?: string | null;
  helped?: string | null;
  triggers?: string | null;
  reason?: string | null;
  // Professional memory (same day): what they now do regularly, one sentence of theirs, and how
  // they felt at the start and the end — CHOSEN from a closed list, never inferred.
  practice?: string | null;
  words?: string | null;
  feeling_start?: Feeling | null;
  feeling_end?: Feeling | null;
}

export const FEELINGS = ['CALM', 'HOPEFUL', 'DETERMINED', 'PROUD', 'RELIEVED', 'TIRED', 'ANXIOUS', 'SAD', 'FRUSTRATED', 'ANGRY', 'ASHAMED', 'CONFUSED'] as const;
export type Feeling = typeof FEELINGS[number];
export const isFeeling = (v: unknown): v is Feeling => typeof v === 'string' && (FEELINGS as readonly string[]).includes(v);

export const MEMORY_FIELDS = ['tried', 'helped', 'triggers', 'reason', 'practice', 'words'] as const;
export type MemoryField = typeof MEMORY_FIELDS[number];
export type MemoryDraft = Record<MemoryField, string | null> & { feeling_start: Feeling | null; feeling_end: Feeling | null };

/** The value BEFORE the step — typed by the person; there is no default and no guess. */
export interface MeasureDraft { kind: MeasureKind; label: string; period: MeasurePeriod; value: number }
export type FollowupDraft = { status: 'MEASURED'; value: number } | { status: 'UNKNOWN' | 'NOT_MEASURED' };

export interface Journey { keeping: boolean; entries: JourneyEntry[] }

export interface JourneyDraft extends Partial<MemoryDraft> { problem: string; understanding: string; step: string | null }

const json = { 'Content-Type': 'application/json' };

/** The person's journey, or null when it could not be read (never a guessed empty one). */
export async function readJourney(): Promise<Journey | null> {
  try {
    const res = await fetch('/api/bff/life/journey', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const body = await res.json() as { data?: Partial<Journey> };
    const d = body?.data;
    if (!d || !Array.isArray(d.entries)) return null;
    return { keeping: d.keeping === true, entries: d.entries };
  } catch {
    return null;
  }
}

/** Turn keeping on, by the person's own tap on "Turn on and keep". */
export async function turnKeepingOn(): Promise<boolean> {
  try {
    const res = await fetch('/api/bff/life/consent', {
      method: 'PUT', credentials: 'include', headers: json,
      body: JSON.stringify({ consent: { JOURNEY: true } }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * C2 D7 (docs/C2_PATTERNS_DESIGN.md §4.1): the summary carries the phone's day AT THE TAP (`kept_day`), read here
 * when keeping is asked for — never later. If the service refuses that day (a phone whose clock is more than a day
 * off), the summary is kept again WITHOUT it, as an unknown day: a day must never cost the person their summary.
 *
 * A 2xx alone is not enough to tell the person it was kept: the answer must carry the created entry with its id
 * (tec-life-service answers POST /journey only after the row is committed). A second read to "confirm" is
 * deliberately not made (review of #161): a failed read after a successful write would say "not kept" about a
 * summary that was, inviting the person to keep it again — a duplicate. The conversation itself is never sent here.
 */
export async function keepEntry(draft: JourneyDraft, now: Date = new Date()): Promise<JourneyEntry | null> {
  try {
    const post = (body: unknown) => fetch('/api/bff/life/journey', {
      method: 'POST', credentials: 'include', cache: 'no-store',
      headers: json, body: JSON.stringify(body),
    });
    let res = await post({ ...draft, kept_day: localDayKey(now) });
    if (res.status === 400) {
      const why = await res.clone().json().catch(() => null) as { message?: unknown } | null;
      if (typeof why?.message === 'string' && why.message.startsWith('kept_day')) res = await post(draft);
    }
    if (!res.ok) return null;
    const body = await res.json().catch(() => null) as { success?: unknown; data?: { entry?: JourneyEntry } } | null;
    // The same contract as a proposal (lib-client/life/proposals.ts): success === true AND the row with its id. The
    // service answers only after the row is committed, so that is the confirmation.
    if (body?.success !== true) return null;
    const entry = body.data?.entry;
    return entry && typeof entry.id === 'string' && entry.id.length > 0 ? entry : null;
  } catch {
    return null;
  }
}

export async function setOutcome(id: string, step_outcome: JourneyOutcome): Promise<boolean> {
  try {
    const res = await fetch(`/api/bff/life/journey/${encodeURIComponent(id)}`, {
      method: 'PATCH', credentials: 'include', headers: json,
      body: JSON.stringify({ step_outcome }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Today's answer about the step — one tap; tapping again the same day changes it. `day` is the person's own. */
export async function setStepToday(id: string, day: string, answer: JourneyOutcome): Promise<boolean> {
  try {
    const res = await fetch(`/api/bff/life/journey/${encodeURIComponent(id)}/today`, {
      method: 'PUT', credentials: 'include', headers: json,
      body: JSON.stringify({ day, answer }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteEntry(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/bff/life/journey/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
  } catch {
    return false;
  }
}

const put = (body: unknown): RequestInit => ({ method: 'PUT', credentials: 'include', headers: json, body: JSON.stringify(body) });

async function entryOf(request: () => Promise<Response>): Promise<JourneyEntry | null> {
  try {
    const res = await request();
    if (!res.ok) return null;
    const out = await res.json() as { data?: { entry?: JourneyEntry } };
    return out?.data?.entry ?? null;
  } catch {
    return null;
  }
}

/** Record the value before the step. Recording it again starts the measure over. */
export function setMeasure(id: string, m: MeasureDraft): Promise<JourneyEntry | null> {
  return entryOf(() => fetch(`/api/bff/life/journey/${encodeURIComponent(id)}/measure`, put(m)));
}

/** Record the value later — or "I don't know" / "I didn't count", which carry no number. */
export function setFollowup(id: string, f: FollowupDraft): Promise<JourneyEntry | null> {
  return entryOf(() => fetch(`/api/bff/life/journey/${encodeURIComponent(id)}/followup`, put(f)));
}

/** Change what Life remembers on one entry — an empty field is cleared. */
export function setMemory(id: string, m: MemoryDraft): Promise<JourneyEntry | null> {
  return entryOf(() => fetch(`/api/bff/life/journey/${encodeURIComponent(id)}/memory`, put(m)));
}

/** "Who I am becoming" — one sentence, the person's own (owner, 2026-10-23). Null when unreadable. */
export interface Self {
  keeping: boolean; statement: string | null;
  /** When it was last written (ISO), as the service returns it; null when absent or unreadable. B1 dates it with this. */
  updated_at?: string | null;
}
const selfOf = (d: Partial<Self>): Self => ({
  keeping: d.keeping === true,
  statement: typeof d.statement === 'string' ? d.statement : null,
  updated_at: typeof d.updated_at === 'string' && Number.isFinite(Date.parse(d.updated_at)) ? d.updated_at : null,
});

export async function readSelf(): Promise<Self | null> {
  try {
    const res = await fetch('/api/bff/life/self', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const d = (await res.json() as { data?: Partial<Self> })?.data;
    return d ? selfOf(d) : null;
  } catch {
    return null;
  }
}

/** Write it, or clear it with an empty sentence. */
export async function setSelf(statement: string): Promise<Self | null> {
  try {
    const res = await fetch('/api/bff/life/self', put({ statement }));
    if (!res.ok) return null;
    const d = (await res.json() as { data?: Partial<Self> })?.data;
    return d ? selfOf(d) : null;
  } catch {
    return null;
  }
}

/** Remove the measure (both values); the summary stays. */
export async function clearMeasure(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/bff/life/journey/${encodeURIComponent(id)}/measure`, { method: 'DELETE', credentials: 'include' });
    return res.ok;
  } catch {
    return false;
  }
}
