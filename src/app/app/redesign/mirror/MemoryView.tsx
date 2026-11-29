'use client';

// B1 — Life Memory, in «My mirror» (owner, 2026-11-28; plan §4 B1; approved Mockup 2 «مرآتي — Life Memory»).
// What the person recorded, newest first, each with its date and its source — built by src/lib/life/memory.ts
// from reads the app already makes: the journey (passed in by MirrorView, which already reads it), the goals
// and «I'm becoming…» (read here). Nothing is written, nothing is kept on the device, no new route.
//
//   • «Keep my journey summaries» off → only that sentence; no item at all, goals included — and the goals and
//     «I'm becoming…» are not even READ: they are requested only once the journey is read and keeping is on
//     (owner review of #143: less data is safer than data fetched and not shown). «I'm becoming…» carries its
//     own `keeping` (the same JOURNEY consent, in the service): when it says off, the sentence is not shown;
//   • words shown exactly as written: `<bdi translate="no">`, never trimmed, summarised or joined;
//   • obstacles collapsed by default — the person opens each one;
//   • a measure: both numbers the person's, with «we don't say the step caused the difference»;
//   • a part that could not be read is said (goals, «I'm becoming…», a record with no readable date, the
//     500-summary cap) — never silently dropped, and the rest still shows.
// Not in B1: «still useful?» (needs storage — backend batch 1), decisions (Phase 2), the start/end feelings.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { C, goldA } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import type { Journey } from '@/lib-client/life/journey';
import { readSelf } from '@/lib-client/life/journey';
import { buildMemory, filterMemory, MEMORY_FILTERS, type MemoryFilter, type MemoryItem } from '@/lib/life/memory';
import { memoryCopy, type MemoryCopy } from '@/lib/life/memory-copy';
import { mirrorCopy } from '@/lib/life/mirror-copy';
import { fill } from '@/lib/life/today-copy';
import { localDigits } from '@/lib/life/digits';
import type { Locale } from '@/lib/i18n/locales';

const PAGE = 20;
const card: CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 };
const muted: CSSProperties = { margin: 0, color: C.subtext, fontSize: 12.5, lineHeight: 1.6 };
const btn: CSSProperties = { minHeight: 44, borderRadius: 12, border: `1px solid ${C.border}`, background: 'transparent', color: C.text, fontSize: 14, cursor: 'pointer', padding: '0 16px', alignSelf: 'flex-start' };

type Goals = { id: string; title: string; created_at: string; status?: string }[];
type Part<T> = { state: 'loading' } | { state: 'failed' } | { state: 'ok'; value: T };

/** The goals, read strictly: a list of objects, or null (never a guessed empty list). */
async function readGoals(): Promise<Goals | null> {
  try {
    const res = await fetch('/api/bff/life/goals', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const body = await res.json() as { data?: { goals?: unknown } };
    const g = body?.data?.goals;
    return Array.isArray(g) && g.every((x) => typeof x === 'object' && x !== null) ? g as Goals : null;
  } catch { return null; }
}

export function MemoryView({ journey, journeyState, onRetryJourney }: {
  journey: Journey | null; journeyState: 'loading' | 'failed' | 'ok'; onRetryJourney: () => void;
}) {
  const { locale } = useTranslation();
  const k = memoryCopy(locale);
  const m = mirrorCopy(locale);
  const [goals, setGoals] = useState<Part<Goals>>({ state: 'loading' });
  const [self, setSelf] = useState<Part<{ keeping: boolean; statement: string | null; updated_at: string | null }>>({ state: 'loading' });
  const [filter, setFilter] = useState<MemoryFilter>('all');
  const [shown, setShown] = useState(PAGE);
  const asked = useRef(0);

  const load = useCallback(() => {
    const n = ++asked.current;
    setGoals({ state: 'loading' }); setSelf({ state: 'loading' });
    void readGoals().then((g) => { if (n === asked.current) setGoals(g ? { state: 'ok', value: g } : { state: 'failed' }); });
    void readSelf().then((s) => { if (n === asked.current) setSelf(s ? { state: 'ok', value: { keeping: s.keeping, statement: s.statement, updated_at: s.updated_at ?? null } } : { state: 'failed' }); });
  }, []);
  // Read the goals and «I'm becoming…» ONLY once the journey is read and keeping is on (owner review of #143).
  const keeping = journeyState === 'ok' && journey?.keeping === true;
  useEffect(() => { if (keeping) load(); }, [keeping, load]);

  const memory = useMemo(() => {
    if (journeyState !== 'ok' || !journey) return null;
    // Keeping off: built from the journey alone, which returns nothing — the goals and self were never read.
    if (!journey.keeping) return buildMemory({ journey, goals: [], self: null, now: new Date() });
    if (goals.state === 'loading' || self.state === 'loading') return null;
    return buildMemory({
      journey, now: new Date(),
      goals: goals.state === 'ok' ? goals.value : [],
      // «I'm becoming…» shown only when its own keeping says on, too.
      self: self.state === 'ok' && self.value.keeping ? self.value : null,
    });
  }, [journey, journeyState, goals, self]);

  const items = memory ? filterMemory(memory.items, filter) : [];
  const date = (day: string) => localDigits(locale, new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)));

  let body;
  if (journeyState === 'failed') {
    body = (
      <div role="alert" data-testid="memory-failed" style={card}>
        <p style={{ margin: 0, color: C.text, fontSize: 14 }}>{m.failed}</p>
        <button type="button" onClick={onRetryJourney} style={btn}>{m.retry}</button>
      </div>
    );
  } else if (!memory) {
    body = <div aria-busy="true" style={{ height: 140, borderRadius: 18, background: C.surface, border: `1px solid ${C.border}`, opacity: 0.6 }} />;
  } else if (!memory.keeping) {
    body = <div data-testid="memory-off" style={card}><p style={{ ...muted, fontSize: 14 }}>{k.off}</p></div>;
  } else {
    body = (
      <>
        <div role="group" aria-label={k.filterLabel} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {MEMORY_FILTERS.map((f) => {
            const on = f === filter;
            return (
              <button key={f} type="button" aria-pressed={on} data-testid={`memory-filter-${f}`} onClick={() => { setFilter(f); setShown(PAGE); }} style={{
                minHeight: 44, padding: '0 14px', borderRadius: 999, cursor: 'pointer', fontSize: 13.5,
                border: `1px solid ${on ? goldA(0.5) : C.border}`, background: on ? goldA(0.16) : 'transparent', color: on ? C.gold : C.text, fontWeight: on ? 700 : 500,
              }}>{k.filter[f]}</button>
            );
          })}
        </div>
        {items.length === 0
          ? <div data-testid="memory-empty" style={card}><p style={{ ...muted, fontSize: 14 }}>{memory.items.length === 0 ? k.none : k.noneFilter}</p></div>
          : (
            <ol data-testid="memory-list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {items.slice(0, shown).map((i) => <Item key={`${i.method}-${i.source_records[0]!.kind}-${i.source_records[0]!.id}`} item={i} k={k} locale={locale} date={date} />)}
            </ol>
          )}
        {items.length > shown && <button type="button" data-testid="memory-more" onClick={() => setShown((n) => n + PAGE)} style={btn}>{k.more}</button>}
        {memory.skipped > 0 && <p data-testid="memory-skipped" style={muted}>{fill(k.skipped, { n: memory.skipped }, locale)}</p>}
        {memory.capped && <p data-testid="memory-capped" style={muted}>{k.capped}</p>}
        {goals.state === 'failed' && <p data-testid="memory-goals-failed" style={muted}>{k.goalsFailed}</p>}
        {self.state === 'failed' && <p data-testid="memory-self-failed" style={muted}>{k.selfFailed}</p>}
        {(goals.state === 'failed' || self.state === 'failed') && <button type="button" data-testid="memory-retry" onClick={load} style={btn}>{m.retry}</button>}
      </>
    );
  }

  return (
    <section data-testid="mirror-memory" aria-labelledby="mirror-memory-h" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <h2 id="mirror-memory-h" style={{ fontSize: 17, fontWeight: 800, margin: '0 0 4px', color: C.text }}>{k.title}</h2>
        <p style={muted}>{k.intro} {k.allTime}</p>
      </div>
      {body}
    </section>
  );
}

function Item({ item, k, locale, date }: { item: MemoryItem; k: MemoryCopy; locale: Locale; date: (d: string) => string }) {
  const rec = item.source_records[0]!;
  const [open, setOpen] = useState(false);
  const obstacle = item.method === 'obstacle';
  const head = `${date(rec.day)} · ${k.kind[item.method]} · ${k.source[rec.kind as keyof MemoryCopy['source']]}`;
  const v = item.value;
  const n = (x: number) => localDigits(locale, x);
  return (
    <li data-testid={`memory-item-${item.method}`} style={{ ...card, gap: 8 }}>
      <div style={{ fontSize: 12.5, color: C.subtext }}>{head}</div>
      {obstacle && !open && (
        <button type="button" aria-expanded={false} data-testid="memory-obstacle-show" onClick={() => setOpen(true)} style={{ ...btn, fontSize: 13.5 }}>{k.obstacleShow}</button>
      )}
      {(!obstacle || open) && v.text !== null && (
        <div translate="no" style={{ fontSize: 15, color: C.text, lineHeight: 1.6 }}><bdi data-testid="memory-text">{item.method === 'goal_started' ? v.text : `«${v.text}»`}</bdi></div>
      )}
      {obstacle && open && (
        <button type="button" aria-expanded={true} data-testid="memory-obstacle-hide" onClick={() => setOpen(false)} style={{ ...btn, fontSize: 13.5 }}>{k.obstacleHide}</button>
      )}
      {v.measure && (
        <div data-testid="memory-measure" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 15, color: C.text, lineHeight: 1.6 }}>
            <bdi translate="no">{v.measure.label}</bdi>:{' '}
            <b>{v.measure.kind === 'RATING_1_5' ? fill(k.outOf5, { n: v.measure.before }, locale) : n(v.measure.before)}</b> <span style={{ color: C.subtext }}>{k.before}</span>
            {` ${k.arrow} `}
            <b>{v.measure.kind === 'RATING_1_5' ? fill(k.outOf5, { n: v.measure.after }, locale) : n(v.measure.after)}</b> <span style={{ color: C.subtext }}>{k.after}</span>
          </div>
          {v.measure.stepOutcome && <div style={muted}>{fill(k.stepThen, { o: k.outcome[v.measure.stepOutcome] })}</div>}
          <div style={muted}>{k.measureNote}</div>
        </div>
      )}
    </li>
  );
}
