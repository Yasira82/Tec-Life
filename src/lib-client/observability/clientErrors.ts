// F2 — the browser side: an error's shape goes to /api/bff/client-error (lib/observability/client-error.ts says what
// the shape is, and why the message is never part of it).
//
// Bookkeeping, so it must never hurt the page: every path ends in a catch, nothing is awaited, a failed send is
// dropped. At most MAX_PER_PAGE reports per page load, and one per distinct error (its name and first frame), so an
// error in a render loop costs one request, not thousands.
import { useEffect } from 'react';
import { buildReport, type ErrorSource } from '@/lib/observability/client-error';

export const MAX_PER_PAGE = 5;
const ROUTE = '/api/bff/client-error';
const seen = new Set<string>();
let sent = 0;
let installed = false;

const csrf = (): string => {
  try { return document.cookie.split('; ').find((c) => c.startsWith('tec_csrf='))?.slice('tec_csrf='.length) ?? ''; }
  catch { return ''; }
};

export function reportClientError(err: unknown, source: ErrorSource): void {
  try {
    if (sent >= MAX_PER_PAGE) return;
    const design = document.documentElement.dataset.lifeDesign === 'new' ? 'new' : 'other';
    const report = buildReport(err, source, { pathname: window.location.pathname, ua: navigator.userAgent, design });
    const key = `${report.name}|${report.frames[0] ?? ''}|${source}`;
    if (seen.has(key)) return;
    seen.add(key);
    sent++;
    void fetch(ROUTE, {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf() },
      body: JSON.stringify(report),
    }).catch(() => undefined);
  } catch { /* never let a report break the page */ }
}

/** Window errors and unhandled rejections. Installed once per page; returns the way to remove them. */
export function installClientErrorListeners(): () => void {
  if (installed || typeof window === 'undefined') return () => undefined;
  installed = true;
  const onError = (e: ErrorEvent) => reportClientError(e.error ?? null, 'error');
  const onRejection = (e: PromiseRejectionEvent) => reportClientError(e.reason, 'unhandledrejection');
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection as EventListener);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection as EventListener);
    installed = false;
  };
}

/** Marks the page with the design on the screen («data-life-design»), so a report can say which one failed. */
export function useDesignMarker(design: 'new'): void {
  useEffect(() => {
    try { document.documentElement.dataset.lifeDesign = design; } catch { /* never break the page */ }
    return () => { try { delete document.documentElement.dataset.lifeDesign; } catch { /* idem */ } };
  }, [design]);
}
