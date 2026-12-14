'use client';

// C1-advanced — the browser side of GET /goals/last-progress (docs/C1_ADVANCED_DESIGN.md §5). The raw `data` is handed
// to evaluateGoals (src/lib/life/friction.ts), which checks it: nothing here interprets it.
import { useEffect, useRef, useState } from 'react';

/** The raw `data`, or null when the read failed. */
export async function readLastProgress(): Promise<unknown | null> {
  try {
    const res = await fetch('/api/bff/life/goals/last-progress', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: unknown };
    return body?.data ?? null;
  } catch { return null; }
}

/**
 * Read again whenever `key` changes (the goals list just re-read — e.g. after progress was logged), so the rule is
 * checked against the record of the same moment. `key` null = the goals are not read yet: nothing is asked. While a
 * read is in flight the result is «loading»: the screens treat it as unread (every goal unevaluated), never as the
 * previous answer.
 */
export function useLastProgress(key: unknown | null): { settled: boolean; data: unknown | null } {
  const [state, setState] = useState<{ settled: boolean; data: unknown | null }>({ settled: false, data: null });
  const asked = useRef(0);
  useEffect(() => {
    const n = ++asked.current;
    setState({ settled: false, data: null });
    if (key === null) return;
    void readLastProgress().then((data) => { if (n === asked.current) setState({ settled: true, data }); });
  }, [key]);
  return state;
}
