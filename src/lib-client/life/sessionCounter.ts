// Stage 1's only trace: +1 on an aggregate counter (First Session Spec §7–§8).
//
// The body is ONE word from a closed set — never the person's text, never an id.
// The page's text stays in React state and nowhere else; this file is the only
// network call the session makes, and the e2e test checks that it stays that way.
// The page sends only what only the page knows. A summary kept and the before/after values
// are counted by tec-life-service itself, after the write succeeds (Tec-core-backend #454) —
// they are not in this list, so the page cannot count them twice.
export const SESSION_METRICS = ['s2_started', 's7_reached', 'm6_yes', 'm6_somewhat', 'm6_no', 'c_resumed', 'g_from_step', 'r_seen'] as const;
export type SessionMetric = (typeof SESSION_METRICS)[number];

/** Fire and forget: a lost count must never block or break the session. */
export function countSession(metric: SessionMetric): void {
  try {
    void fetch('/api/bff/life/session/count', {
      method: 'POST', credentials: 'include', keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metric }),
    }).catch(() => { /* a count is not worth an error the person sees */ });
  } catch { /* same */ }
}

/** F3: the browser's marker for `r_seen` — a UTC date (YYYY-MM-DD), nothing else. Not a token, not an id. */
export const REDESIGN_SEEN_KEY = 'life_r_seen_day';

/**
 * F3 (docs/REDESIGN_ROLLOUT_DESIGN.md §7.3): +1 on `r_seen` the first time this browser shows the redesign on a UTC day,
 * so the owner's reading counts browser-days that got it. Not people: no id is sent or kept.
 *  · The marker is written only once the count was accepted, so a refused or lost count is tried on the next load.
 *  · A browser that cannot read the marker sends nothing: an under-count, never a count on every load.
 *  · Fire and forget, like every count here: it never throws and never waits.
 */
export function countRedesignSeenToday(now: Date = new Date()): void {
  try {
    const day = now.toISOString().slice(0, 10);
    let last: string | null;
    try { last = localStorage.getItem(REDESIGN_SEEN_KEY); } catch { return; }
    if (last === day) return;
    void fetch('/api/bff/life/session/count', {
      method: 'POST', credentials: 'include', keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metric: 'r_seen' }),
    }).then((res) => {
      if (res.ok) { try { localStorage.setItem(REDESIGN_SEEN_KEY, day); } catch { /* the next load tries again */ } }
    }).catch(() => { /* a count is not worth an error the person sees */ });
  } catch { /* same */ }
}
