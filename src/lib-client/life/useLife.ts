'use client';

import { asBudget, asCashflow, asListOf, isObj, oneOf, optNum, optStr } from './shapes';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LIFE_AREAS, type LifeArea } from '@/lib/life/future-copy';

// TEC Life (C-106) client hooks. Self-declared personal context — the caller's own
// goals + preferences only (server scopes by session; the client never sends identity).

export const GOAL_STATUSES = ['ACTIVE', 'DONE', 'ARCHIVED'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export interface Goal {
  id:            string;
  title:         string;
  description:   string | null;
  status:        GoalStatus;
  target_date:   string | null;
  target_amount: number | null; // optional π target — enables progress tracking
  progress:      number;        // π logged toward the target
  area?:         LifeArea | null; // «مستقبلي»: the life area it serves, if the person chose one
  created_at:    string;
  updated_at:    string;
}

// Activity timeline item (C-106 §4) — the caller's own economic event, presented
// from Analytics (eventual consistency). Life never re-derives transaction truth.
export interface ActivityEvent {
  id:         string;
  type:       string;
  payload:    Record<string, unknown> | null;
  created_at: string;
}

// ── Item parsers (owner review of #128, 14 Dec 2026) ─────────
// Each list item is checked field by field before a screen sees it. The fields a screen reads without a guard
// (ids, titles, the status or level it switches on, the dates it formats) must be there with the right type, or
// the item is dropped. A nullable field that is absent reads as null; one that is there with the wrong type drops
// the item too. Fields the type does not name are kept as they came (a later reader may use them).

export function parseGoal(g: Record<string, unknown>): Goal | null {
  const status = oneOf(GOAL_STATUSES, g.status);
  const description = optStr(g.description);
  const target_date = optStr(g.target_date);
  const target_amount = optNum(g.target_amount);
  const progress = typeof g.progress === 'number' && Number.isFinite(g.progress) ? g.progress : null;
  if (typeof g.id !== 'string' || typeof g.title !== 'string' || !status || progress === null
    || typeof g.created_at !== 'string' || typeof g.updated_at !== 'string'
    || description === undefined || target_date === undefined || target_amount === undefined) return null;
  // An area this build does not know yet reads as «no area»: the goal still shows, under no area.
  const area = g.area === undefined ? undefined : oneOf(LIFE_AREAS, g.area);
  return { ...g, id: g.id, title: g.title, description, status, target_date, target_amount, progress, area, created_at: g.created_at, updated_at: g.updated_at };
}

export function parseActivityEvent(e: Record<string, unknown>): ActivityEvent | null {
  // Analytics keeps created_at nullable; an event with no time has no place on a timeline.
  if (typeof e.id !== 'string' || typeof e.type !== 'string' || typeof e.created_at !== 'string') return null;
  return { ...e, id: e.id, type: e.type, payload: isObj(e.payload) ? e.payload : null, created_at: e.created_at };
}

// The service wraps payloads as { success, data: {...} }.
async function readJson(res: Response): Promise<Record<string, unknown>> {
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = (json?.error as string) ?? `Request failed (${res.status})`;
    throw new Error(err);
  }
  return (json?.data as Record<string, unknown>) ?? json;
}

// ── Goals ────────────────────────────────────────────────────
export function useGoals() {
  const [goals,   setGoals]   = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [busy,    setBusy]    = useState(false);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fetch('/api/bff/life/goals', { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => setGoals(asListOf(d.goals, parseGoal)))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load goals'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => reload(), [reload]);

  // true when the server kept it — so a form can stay open on a refusal (the redesign's goal
  // sheet closes only on success). Callers that ignore the answer behave exactly as before.
  const mutate = useCallback(async (fn: () => Promise<Response>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await readJson(await fn());
      reload();
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Action failed');
      return false;
    } finally {
      setBusy(false);
    }
  }, [reload]);

  const addGoal = useCallback((title: string, targetAmount?: number, description?: string, area?: LifeArea | null) =>
    mutate(() => fetch('/api/bff/life/goals', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        ...(targetAmount && targetAmount > 0 ? { target_amount: targetAmount } : {}),
        ...(description ? { description } : {}),
        ...(area ? { area } : {}),
      }),
    })), [mutate]);

  const setArea = useCallback((id: string, area: LifeArea | null) =>
    mutate(() => fetch(`/api/bff/life/goals/${id}`, {
      method: 'PATCH', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ area }),
    })), [mutate]);

  /** A goal's steps live in its description (lib/life/steps.ts); ticking one rewrites it. */
  const setDescription = useCallback((id: string, description: string) =>
    mutate(() => fetch(`/api/bff/life/goals/${id}`, {
      method: 'PATCH', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: description || null }),
    })), [mutate]);

  const addProgress = useCallback((id: string, delta: number) =>
    mutate(() => fetch(`/api/bff/life/goals/${id}/progress`, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta }),
    })), [mutate]);

  const setStatus = useCallback((id: string, status: GoalStatus) =>
    mutate(() => fetch(`/api/bff/life/goals/${id}`, {
      method: 'PATCH', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })), [mutate]);

  /** Several fields at once, through the same PATCH route and schema (the redesign's edit sheet). */
  const updateGoal = useCallback((id: string, patch: { title?: string; description?: string | null; target_amount?: number | null; area?: LifeArea | null }) =>
    mutate(() => fetch(`/api/bff/life/goals/${id}`, {
      method: 'PATCH', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })), [mutate]);

  const removeGoal = useCallback((id: string) =>
    mutate(() => fetch(`/api/bff/life/goals/${id}`, { method: 'DELETE', credentials: 'include' })),
    [mutate]);

  return { goals, loading, error, busy, reload, addGoal, addProgress, setStatus, setDescription, setArea, updateGoal, removeGoal };
}

// ── Skills (C-106 §4) ────────────────────────────────────────
//
// A LADDER, not a score. `SOURCE` is on every row from day one so an
// activity-inferred skill has an honest place to land — it is not populated
// yet, because inferring one means reading activity Analytics owns.

export const SKILL_LEVELS = ['LEARNING', 'PRACTISING', 'PROFICIENT', 'EXPERT'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export interface Skill {
  id:         string;
  name:       string;
  level:      SkillLevel;
  source:     'SELF_DECLARED' | 'ACTIVITY_INFERRED';
  note:       string | null;
  created_at: string;
  updated_at: string;
}

export const SKILL_SOURCES = ['SELF_DECLARED', 'ACTIVITY_INFERRED'] as const;

export function parseSkill(k: Record<string, unknown>): Skill | null {
  const level = oneOf(SKILL_LEVELS, k.level);
  const source = oneOf(SKILL_SOURCES, k.source);
  const note = optStr(k.note);
  if (typeof k.id !== 'string' || typeof k.name !== 'string' || !level || !source || note === undefined
    || typeof k.created_at !== 'string' || typeof k.updated_at !== 'string') return null;
  return { ...k, id: k.id, name: k.name, level, source, note, created_at: k.created_at, updated_at: k.updated_at };
}

export function useSkills() {
  const [skills,  setSkills]  = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [busy,    setBusy]    = useState(false);

  // Only the NEWEST read may write: a read that answers after a later one (started when the list was
  // first shown, overtaken by the read after an edit) must not put an older list back. Owner review of
  // the redesign chain, 28 Nov 2026. A late answer changes nothing — not the list, the error or loading.
  const asked = useRef(0);
  const reload = useCallback(() => {
    const n = ++asked.current;
    const current = () => n === asked.current;
    setLoading(true);
    setError(null);
    fetch('/api/bff/life/skills', { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => { if (current()) setSkills(asListOf(d.skills, parseSkill)); })
      .catch((e: unknown) => { if (current()) setError(e instanceof Error ? e.message : 'Failed to load skills'); })
      .finally(() => { if (current()) setLoading(false); });
  }, []);

  useEffect(() => reload(), [reload]);

  const mutate = useCallback(async (fn: () => Promise<Response>) => {
    setBusy(true);
    setError(null);
    try {
      await readJson(await fn());
      reload();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }, [reload]);

  const addSkill = useCallback((name: string, level?: SkillLevel) =>
    mutate(() => fetch('/api/bff/life/skills', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, ...(level ? { level } : {}) }),
    })), [mutate]);

  const setLevel = useCallback((id: string, level: SkillLevel) =>
    mutate(() => fetch(`/api/bff/life/skills/${id}`, {
      method: 'PATCH', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level }),
    })), [mutate]);

  const removeSkill = useCallback((id: string) =>
    mutate(() => fetch(`/api/bff/life/skills/${id}`, { method: 'DELETE', credentials: 'include' })),
    [mutate]);

  return { skills, loading, error, busy, reload, addSkill, setLevel, removeSkill };
}

// ── Trajectory (C-106 §4 — "where the user is headed") ───────
//
// A pace computed from the user's OWN logged steps, and what that pace
// reaches. `projectable` is false far more often than it is true — one entry,
// or several on a single day, is not a pace — and the screen must respect that
// rather than filling the gap with a number.

export interface TrajectoryGoal {
  id:        string;
  title:     string;
  remaining: number;
  eta_days:  number;
  eta_date:  string;
}

export interface Trajectory {
  window_days:         number;
  entries:             number;
  active_days:         number;
  pi_logged:           number;
  pi_per_week:         number;
  first_entry_at:      string | null;
  completed_in_window: number;
  projectable:         boolean;
  goals:               TrajectoryGoal[];
}

export function useTrajectory(windowDays = 30) {
  const [trajectory, setTrajectory] = useState<Trajectory | null>(null);
  const [loading,    setLoading]    = useState(true);

  useEffect(() => {
    let alive = true;
    fetch(`/api/bff/life/trajectory?window_days=${windowDays}`, { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => { if (alive) setTrajectory(d.trajectory && typeof d.trajectory === 'object' && Array.isArray((d.trajectory as { goals?: unknown }).goals) ? d.trajectory as Trajectory : null); })
      // Fail closed to null: no trajectory panel at all is honest, a zeroed one
      // would read as "you have logged nothing" when the truth is "we could not
      // ask".
      .catch(() => { if (alive) setTrajectory(null); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [windowDays]);

  return { trajectory, loading };
}

// ── Preferences ──────────────────────────────────────────────
export function usePreferences() {
  const [prefs,   setPrefs]   = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fetch('/api/bff/life/preferences', { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => setPrefs(d.preferences && typeof d.preferences === 'object' && !Array.isArray(d.preferences) ? d.preferences as Record<string, string> : {}))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load preferences'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => reload(), [reload]);

  const save = useCallback(async (next: Record<string, string>) => {
    setSaving(true);
    setError(null);
    // optimistic
    setPrefs((p) => ({ ...p, ...next }));
    try {
      const res  = await fetch('/api/bff/life/preferences', {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: next }),
      });
      const data = await readJson(res);
      setPrefs((data.preferences as Record<string, string>) ?? {});
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save');
      reload(); // roll back to server truth
    } finally {
      setSaving(false);
    }
  }, [reload]);

  return { prefs, loading, saving, error, save };
}

// ── Consent + right to delete (C-106 §5 · §11 P0-1) ──────────
//
// The two halves of the sentence on Life's own home screen: "your data is
// yours — private, and never used without your consent."

// Kept in step with the Prisma enum. INTENT joined the set after the first
// five and needed no backfill: with "absence is a NO", a category nobody has a
// row for is denied for everybody, automatically.
export const LIFE_DATA_CATEGORIES = [
  'GOALS', 'SKILLS', 'PREFERENCES', 'ACTIVITY', 'TRAJECTORY', 'INTENT', 'BUDGET',
  // Not data shared with a reader — permission for the weekly check-in reminder.
  'CHECKIN',
  // Not data shared with a reader — permission to KEEP the summaries the person
  // confirms (Life memory v1). Turning it off deletes them.
  'JOURNEY',
  // Permission to keep FULL conversations, encrypted (owner, 2026-10-18). Off until
  // turned on; turning it off deletes them.
  'CONVERSATIONS',
] as const;
export type LifeDataCategory = (typeof LIFE_DATA_CATEGORIES)[number];

export interface ConsentEntry {
  category:   LifeDataCategory;
  granted:    boolean;
  updated_at: string | null; // null = never answered, which is a NO
}

/** A row with a category this build does not know, or a `granted` that is not a boolean, is dropped: a switch is
 *  drawn only for a permission whose state was read (a switch drawn OFF because it could not be read is a lie). */
export function parseConsentEntry(c: Record<string, unknown>): ConsentEntry | null {
  const category = oneOf(LIFE_DATA_CATEGORIES, c.category);
  const updated_at = optStr(c.updated_at);
  if (!category || typeof c.granted !== 'boolean' || updated_at === undefined) return null;
  return { ...c, category, granted: c.granted, updated_at };
}

export function useConsent() {
  const [consent, setConsent] = useState<ConsentEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    fetch('/api/bff/life/consent', { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => setConsent(asListOf(d.consent, parseConsentEntry)))
      // Fail closed to an empty list: the screen then shows nothing to toggle
      // rather than a row of switches whose state it could not read. A switch
      // drawn OFF because a fetch failed is a lie about a permission.
      .catch((e: unknown) => { setConsent([]); setError(e instanceof Error ? e.message : 'Failed to load'); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => reload(), [reload]);

  // true when the server stored it. Callers that ignore the answer behave as before; the
  // redesign's privacy section uses it to keep a confirmation open until the result is known.
  const grant = useCallback(async (category: LifeDataCategory, granted: boolean): Promise<boolean> => {
    setSaving(true);
    setError(null);
    // Optimistic, then reconciled with the server's answer — the toggle must
    // move under a thumb, but what it settles on is what was actually stored.
    setConsent((prev) => prev.map((c) => (c.category === category ? { ...c, granted } : c)));
    try {
      const res = await fetch('/api/bff/life/consent', {
        method: 'PUT', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: { [category]: granted } }),
      });
      const data = await readJson(res);
      setConsent((data.consent as ConsentEntry[]) ?? []);
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save');
      reload(); // roll back to server truth
      return false;
    } finally {
      setSaving(false);
    }
  }, [reload]);

  return { consent, loading, saving, error, grant, reload };
}

// ── Intent (C-106 §4 — "what the user is trying to do now") ──
//
// Shown on the Privacy screen rather than the home screen, and that placement
// is the design: the value of showing someone their own intent window is not
// news (they just did those things) — it is TRANSPARENCY. This is the thing
// Life would tell another runtime about them, sitting directly under the
// switch that decides whether it may.

export interface IntentSignal { kind: string; at: string }

export interface Intent {
  signals:    IntentSignal[];
  intent:     string | null;
  expires_in: number | null; // seconds left in the window
}

export function useIntent() {
  const [intent, setIntent] = useState<Intent | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/bff/life/intent', { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => { if (alive) setIntent(d.intent && typeof d.intent === 'object' && !Array.isArray(d.intent) ? d.intent as Intent : null); })
      // Null, never an empty-looking window: "we could not ask" and "there is
      // nothing there" are different, and only one of them should be shown as
      // an answer.
      .catch(() => { if (alive) setIntent(null); });
    return () => { alive = false; };
  }, []);

  return intent;
}

export interface PurgeResult {
  goals: number; skills: number; preferences: number; budgets: number; consents: number;
}

/** Purge the caller's Life data. Irreversible; the caller confirms first. */
export async function purgeLifeData(): Promise<PurgeResult> {
  const res  = await fetch('/api/bff/life/data', { method: 'DELETE', credentials: 'include' });
  const data = await readJson(res);
  return (data.deleted as PurgeResult) ?? { goals: 0, skills: 0, preferences: 0, budgets: 0, consents: 0 };
}

// ── Subscription (Pro entitlement — read from commerce, the Subscription owner) ──
export function useSubscription() {
  const [plan,          setPlan]          = useState<string | null>(null);
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);
  const [isExpired,     setIsExpired]     = useState(false);
  const [loading,       setLoading]       = useState(true);

  useEffect(() => {
    let alive = true;
    fetch('/api/bff/subscription', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json().catch(() => ({})))
      .then((j: Record<string, unknown>) => {
        const data = (j?.data ?? j) as Record<string, unknown>;
        const sub  = (data?.subscription ?? data) as Record<string, unknown>;
        const raw  = typeof sub?.plan === 'string' ? sub.plan : null;

        // A paid plan is an entitlement ONLY while the period is live. There is no
        // auto-renewal (Pi U2A is one-time), so surface daysRemaining/isExpired to
        // prompt a re-subscribe before the month lapses. Gate on isActive + expiry
        // (with a date fallback) so the badge/benefit end when the month lapses.
        const end       = typeof sub?.current_period_end === 'string' ? new Date(sub.current_period_end) : null;
        const expired   = sub?.isExpired === true || (end !== null && end.getTime() < Date.now());
        const inactive  = sub?.isActive === false;
        const effective = raw && (expired || inactive) ? 'FREE' : raw;

        // daysRemaining from commerce when present; else derive from the period end.
        const days = typeof sub?.daysRemaining === 'number'
          ? sub.daysRemaining
          : end
            ? Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86_400_000))
            : null;

        if (alive) {
          setPlan(effective);
          setDaysRemaining(days);
          setIsExpired(Boolean(expired));
        }
      })
      .catch(() => { if (alive) { setPlan(null); setDaysRemaining(null); setIsExpired(false); } })   // fail closed → FREE
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  return { plan, daysRemaining, isExpired, loading };
}

// ── Budget + cash flow (L1) ──────────────────────────────────────────────────
// The caps are Life's own; what was spent or received is the owning services'
// answer, presented. `null` on a line means "could not be read", and the screen
// says so — it never draws a 0 for it.

export interface BudgetLine { category: string; cap_pi: string; spent_pi: string | null; pct: number | null; over: boolean | null }
export interface Budget {
  period:       string;
  lines:        BudgetLine[];
  unallocated:  { source: string; spent_pi: string }[];
  spent_total:  string | null;
  spent_status: number | 'partial' | null;
}

export function useBudget(period?: string) {
  const [budget,  setBudget]  = useState<Budget | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [busy,    setBusy]    = useState(false);
  const q = period ? `?period=${encodeURIComponent(period)}` : '';

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/bff/life/budget${q}`, { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => { const b = asBudget(d); setBudget(b); if (!b) setError('Unexpected budget'); })
      .catch((e: unknown) => { setBudget(null); setError(e instanceof Error ? e.message : 'Failed to load budget'); })
      .finally(() => setLoading(false));
  }, [q]);

  useEffect(() => reload(), [reload]);

  // Resolves true when the server accepted the change, false when it did not — a caller that closes a form
  // on success must know which (the redesign's budget, A1). The current design ignores the value.
  const mutate = useCallback(async (fn: () => Promise<Response>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await readJson(await fn());
      reload();
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Action failed');
      return false;
    } finally {
      setBusy(false);
    }
  }, [reload]);

  const setCap = useCallback((category: string, cap_pi: string) =>
    mutate(() => fetch('/api/bff/life/budget', {
      method: 'PUT', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, cap_pi, ...(period ? { period } : {}) }),
    })), [mutate, period]);

  const removeCap = useCallback((category: string) =>
    mutate(() => fetch(`/api/bff/life/budget/${encodeURIComponent(category)}${q}`, { method: 'DELETE', credentials: 'include' })),
    [mutate, q]);

  return { budget, loading, error, busy, reload, setCap, removeCap };
}

export interface CashflowSide { total: string; lines: { label: string; amount_pi: string; at: string | null }[] }
export interface Cashflow {
  period:     string;
  in:         CashflowSide | null;
  in_status:  number | 'partial' | null;
  out:        CashflowSide | null;
  out_status: number | 'partial' | null;
  net:        string | null;
}

export function useCashflow(period?: string) {
  const [cashflow, setCashflow] = useState<Cashflow | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const q = period ? `?period=${encodeURIComponent(period)}` : '';
  // Only the newest read may write: a retry tapped while an older read is still out must not be overwritten by it.
  const asked = useRef(0);

  const reload = useCallback(() => {
    const n = ++asked.current;
    // A new read clears the last one at once: a figure from an earlier read is never shown while (or after)
    // a new read is out — on failure the screen says so, it does not keep the old numbers (owner review of #140).
    setCashflow(null);
    setLoading(true);
    setError(null);
    fetch(`/api/bff/life/cashflow${q}`, { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => { if (n === asked.current) { const c = asCashflow(d); setCashflow(c); if (!c) setError('Unexpected cash flow'); } })
      .catch((e: unknown) => { if (n === asked.current) { setCashflow(null); setError(e instanceof Error ? e.message : 'Failed to load cash flow'); } })
      .finally(() => { if (n === asked.current) setLoading(false); });
  }, [q]);

  useEffect(() => { reload(); }, [reload]);

  return { cashflow, loading, error, reload };
}

export function useActivity(limit = 25) {
  const [events,  setEvents]  = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/bff/life/activity?limit=${limit}`, { credentials: 'include', cache: 'no-store' })
      .then(readJson)
      .then((d) => setEvents(asListOf(Array.isArray(d) ? d : (d as { data?: unknown }).data, parseActivityEvent)))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load activity'))
      .finally(() => setLoading(false));
  }, [limit]);

  useEffect(() => reload(), [reload]);

  return { events, loading, error, reload };
}
