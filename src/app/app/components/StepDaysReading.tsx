'use client';

// The owner's reading of how many people answer their step on how many days (Tec-core-backend:
// GET /identity/life/admin/step-days-distribution; docs/C2_PATTERNS_DESIGN.md §10, D5). Counts only: every count under
// 5 comes back as null and reads "fewer than 5"; no name, date or text ever reaches this screen. It says whether the
// D5 review point is reached, as a fact — it launches nothing. Shown only to an admin: the service answers 403 to
// everyone else, and then this renders nothing. While a deletion is open the service answers 503 { error:
// 'DELETION_OPEN' } — after its admin check, so only an admin ever gets it — and this says so. Any OTHER 503 (the
// gateway unreachable, the service starting) reaches every person, so it shows nothing: an admin card must never
// appear to someone who is not an admin.
import { useEffect, useRef, useState } from 'react';
import { C } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { stepDaysCopy } from '@/lib/life/step-days-copy';
import { localDigits, localDigitsInCopy } from '@/lib/life/digits';
import { card } from './shared';

type N = number | null;
const BANDS = ['1-4', '5-9', '10-19', '20-31'] as const;
interface Report {
  window_days: number;
  people: N;
  by_days: Record<(typeof BANDS)[number], N>;
  at_least_10: N;
}
/** The D5 floor: 5 people with 10+ answered days (null means under 5, so not reached). */
const D5_PEOPLE = 5;

const isN = (v: unknown): v is N => v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Exactly these keys — no more, no fewer (owner review of #153: a field the contract does not name is refused). */
const hasExactly = (o: object, keys: readonly string[]) => {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k));
};
const ROOT_KEYS = ['window_days', 'people', 'by_days', 'at_least_10'] as const;
/** The report's shape exactly — anything else is not shown (a wrong number is worse than none). Every key, at the
 *  root and in `by_days`, is the contract's and only the contract's: an extra field (an id, a name) refuses the
 *  whole report, so nothing the contract does not name can ever reach this screen. */
export function parseStepDays(raw: unknown): Report | null {
  if (!isObject(raw) || !hasExactly(raw, ROOT_KEYS)) return null;
  if (raw.window_days !== 30 || !isN(raw.people) || !isN(raw.at_least_10)) return null;
  const b = raw.by_days;
  if (!isObject(b) || !hasExactly(b, BANDS) || !BANDS.every((k) => isN(b[k]))) return null;
  return raw as unknown as Report;
}

type View = { kind: 'none' } | { kind: 'busy' } | { kind: 'report'; report: Report };

/** `onAvailable`: told once, after the reading — or its «deletion open» note, which only an admin gets — has
 *  rendered: available, not necessarily visible (AdminReadings.tsx). Any other refusal renders and tells nothing. */
/** `onAdminAnswer`: told once, when the SERVICE answered as only an admin's request is answered — 200 (whatever its
 *  body, even one `parseStepDays` refuses) or 503 DELETION_OPEN. It says nothing about what is drawn; AdminReadings
 *  uses it only to decide whether to ask the other two readings (F1, #158). Never a 401/403/other 5xx/network fail. */
export function StepDaysReading({ onAvailable, onAdminAnswer }: { onAvailable?: () => void; onAdminAnswer?: () => void } = {}) {
  const { locale } = useTranslation();
  const s = stepDaysCopy(locale);
  const [view, setView] = useState<View>({ kind: 'none' });
  const told = useRef(false);
  const answered = useRef(false);
  const adminAnswer = useRef(onAdminAnswer);
  adminAnswer.current = onAdminAnswer;
  const sayAnswered = () => { if (!answered.current) { answered.current = true; adminAnswer.current?.(); } };
  useEffect(() => { if (view.kind !== 'none' && !told.current) { told.current = true; onAvailable?.(); } }, [view, onAvailable]);
  const d = (t: string) => localDigitsInCopy(locale, t);

  useEffect(() => {
    let live = true;
    fetch('/api/bff/life/admin/step-days-distribution', { credentials: 'include', cache: 'no-store' })
      .then(async (r) => {
        if (!live) return;
        const body = (await r.json().catch(() => null)) as { data?: unknown; error?: unknown } | null;
        if (!live) return;
        if (r.status === 503 && body?.error === 'DELETION_OPEN') { sayAnswered(); setView({ kind: 'busy' }); return; }
        if (!r.ok) return;                                          // not an admin, or unreachable — nothing to show
        sayAnswered();                                              // the service let this request through
        const report = parseStepDays(body?.data);
        if (live && report) setView({ kind: 'report', report });
      })
      .catch(() => { /* unreachable — nothing to show */ });
    return () => { live = false; };
  }, []);

  if (view.kind === 'none') return null;
  const title = <div style={{ fontSize: 15, fontWeight: 800, color: C.text, marginBottom: 4 }}>{s.title}</div>;
  if (view.kind === 'busy') {
    return (
      <section data-testid="step-days-reading" data-state="busy" style={{ ...card, marginTop: 16 }}>
        {title}
        <div style={{ fontSize: 12.5, color: C.subtext }}>{d(s.busy)}</div>
      </section>
    );
  }

  const r = view.report;
  const n = (v: N) => (v == null ? d(s.fewer) : localDigits(locale, v));
  const line = (label: string, v: N, id: string) => <div data-testid={id}>{label}: <bdi>{n(v)}</bdi></div>;
  const reached = r.at_least_10 != null && r.at_least_10 >= D5_PEOPLE;

  return (
    <section data-testid="step-days-reading" data-state="report" style={{ ...card, marginTop: 16 }}>
      {title}
      <div style={{ fontSize: 12.5, color: C.subtext, lineHeight: 1.5, marginBottom: 8 }}>{d(s.hint)}</div>
      <div style={{ fontSize: 12.5, color: C.subtext, lineHeight: 1.7 }}>
        {line(s.people, r.people, 'step-days-people')}
        {BANDS.map((b) => line(d(s.band.replace('{r}', b.replace('-', '–'))), r.by_days[b], `step-days-band-${b}`))}
        {line(d(s.atLeast10), r.at_least_10, 'step-days-at-least-10')}
        <div data-testid="step-days-review" data-reached={reached ? 'true' : 'false'} style={{ marginTop: 8 }}>
          {d(s.review)} {d(reached ? s.reviewReached : s.reviewNotYet)}
        </div>
      </div>
    </section>
  );
}
