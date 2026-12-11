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
 *
 * The day is RESERVED in the marker before the count is sent (review of #163), so the browser sends at most one:
 *  · `<day>~` = reserved (a count is on its way, or went and its answer was lost); `<day>` = counted. Either one
 *    means "not again today".
 *  · No reservation written (storage refuses the write) → nothing is sent. Before, the count went first and a marker
 *    that could not be written afterwards meant a count on every load.
 *  · Two tabs opening at once: the read-reserve step runs under one Web Lock for this origin, so the second tab finds
 *    the first one's reservation. A browser WITHOUT Web Locks sends nothing (re-review of #163): read-write-reread
 *    on localStorage is not atomic across tabs, so it cannot promise one count. Every browser Life targets has them
 *    (Pi Browser is Chromium; Safari since 15.4) — this is an under-count on old browsers, never a double count.
 *  · Only a count the service REFUSED (a 4xx) releases the reservation, so the next load tries again. A 5xx, a lost
 *    answer or a tab closed while the count is in flight leave the outcome unknown: the reservation stands for the
 *    day — an under-count at worst, never a double one.
 *  · Fire and forget, like every count here: it never throws and never waits.
 */
export function countRedesignSeenToday(now: Date = new Date()): void {
  try {
    const day = now.toISOString().slice(0, 10);
    const token = `${day}~${Math.random().toString(36).slice(2, 10)}`;
    const reserve = (): boolean => {
      try {
        const last = localStorage.getItem(REDESIGN_SEEN_KEY);
        if (last === day || last?.startsWith(`${day}~`)) return false;
        localStorage.setItem(REDESIGN_SEEN_KEY, token);
        return localStorage.getItem(REDESIGN_SEEN_KEY) === token; // the write took (storage may silently refuse)
      } catch { return false; }
    };
    const release = () => {
      try { if (localStorage.getItem(REDESIGN_SEEN_KEY) === token) localStorage.removeItem(REDESIGN_SEEN_KEY); } catch { /* stays reserved: an under-count */ }
    };
    const send = () => {
      void fetch('/api/bff/life/session/count', {
        method: 'POST', credentials: 'include', keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metric: 'r_seen' }),
      }).then((res) => {
        // Only a 4xx proves the count was NOT recorded (the service refused it: unknown metric, no session, rate
        // limit) — then the day is released and the next load tries again. A 5xx may come from the gateway after the
        // service counted (502/504), and a network error may be a lost answer: the outcome is unknown, so the
        // reservation stands for the day (re-review of #163) — an under-count at worst, never a second count.
        if (res.status >= 400 && res.status < 500) return release();
        if (!res.ok) return;
        try { localStorage.setItem(REDESIGN_SEEN_KEY, day); } catch { /* the reservation stands for the day */ }
      }).catch(() => { /* answer lost: unknown outcome, the reservation stands for the day */ });
    };
    const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
    if (!locks?.request) return; // no exclusive reservation possible → no count (an under-count, never a double)
    void locks.request('life_r_seen', () => { if (reserve()) send(); }).catch(() => { /* no lock, no count */ });
  } catch { /* a count is not worth an error the person sees */ }
}
