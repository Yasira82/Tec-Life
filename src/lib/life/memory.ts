// B1 — Life Memory (owner, 2026-11-28; KB audits/LIFE_INTELLIGENCE_IMPLEMENTATION_PLAN_2026-11-28.md §4 B1 and
// the approved Mockup 2, «مرآتي — Life Memory»): what the person recorded, in time order. Nothing here is
// written by Life about them — every item is their own words or their own numbers, with its date and source.
//
// Pure: it reads what the screen already holds (the journey, the goals, «I'm becoming…»), keeps no copy and
// writes nothing. Every item is an Observation (C0, src/lib/life/observation.ts): kind 'memory', a method
// from C0's list, the source record it came from, its day.
//
// Rules (plan §4 B1 · owner):
//   • JOURNEY off → nothing at all, not even goals: the memory shows only while «keep my journey summaries»
//     is on (the service still returns entries when it is off — that is not a permission to show them);
//   • words exactly as written — never trimmed inside, summarised, translated or joined;
//   • a record whose date cannot be read is left out and COUNTED, so the screen can say so — never silently;
//   • the journey read is capped at 500 (JOURNEY_READ_CAP): at the cap the screen says only the latest are shown;
//   • a measure is a memory only when BOTH values were recorded (a «before» alone is Friction, C1);
//   • obstacles are collapsed by default — the screen decides that; here they are only marked;
//   • not in B1: the «still useful?» answer (needs a table — backend batch 1), decisions (Phase 2), and the
//     start/end feelings (C0 defines no method for them; adding one is its own decision).
import type { Journey, JourneyEntry, JourneyOutcome, MeasureKind, MeasurePeriod } from '@/lib-client/life/journey';
import { makeObservation, type MethodKey, type Observation, type SourceRecord } from './observation';
import { localDayKey } from './step-week';
import { JOURNEY_READ_CAP } from './deletion-count';

export type MemoryKind = 'goal_started' | 'helped' | 'tried' | 'obstacle' | 'reason' | 'practice' | 'words' | 'measure' | 'becoming';

export interface MemoryMeasure {
  label: string;
  kind: MeasureKind;
  period: MeasurePeriod | null;
  before: number;
  after: number;
  /** The step's outcome as the person last set it on that summary; null when none. */
  stepOutcome: JourneyOutcome | null;
}

export interface MemoryValue {
  /** The person's own words — for every kind except measure. */
  text: string | null;
  measure: MemoryMeasure | null;
}

export type MemoryItem = Observation<MemoryValue> & { method: MemoryKind };

export type MemoryFilter = 'all' | 'helped' | 'obstacles' | 'results';
export const MEMORY_FILTERS: readonly MemoryFilter[] = ['all', 'helped', 'obstacles', 'results'];
/** Which kinds each filter shows. «all» shows every kind. */
export const FILTER_KINDS: Record<Exclude<MemoryFilter, 'all'>, readonly MemoryKind[]> = {
  helped:    ['helped', 'practice'],
  obstacles: ['obstacle', 'tried'],
  results:   ['measure', 'goal_started'],
};

export interface MemoryInput {
  journey: Journey;
  /** Goals as the service returns them; only id, title and created_at are read. */
  goals: readonly { id: string; title: string; created_at: string; status?: string }[];
  /** «I'm becoming…» with its date; null when there is none. */
  self: { statement: string | null; updated_at: string | null } | null;
  now: Date;
}

export interface Memory {
  /** False when JOURNEY is off: nothing is shown, and items is empty. */
  keeping: boolean;
  /** Newest first. */
  items: MemoryItem[];
  /** Records left out because their date could not be read. */
  skipped: number;
  /** The journey read came back at its cap: older summaries may be missing. */
  capped: boolean;
}

const TEXT_FIELDS: readonly [keyof JourneyEntry, MemoryKind][] = [
  ['helped', 'helped'], ['tried', 'tried'], ['triggers', 'obstacle'], ['reason', 'reason'], ['practice', 'practice'], ['words', 'words'],
];
// Within one day, the order a person reads a summary in.
const KIND_ORDER: readonly MemoryKind[] = ['measure', 'becoming', 'helped', 'practice', 'words', 'reason', 'tried', 'obstacle', 'goal_started'];

const dayOf = (iso: unknown): string | null => {
  if (typeof iso !== 'string') return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? localDayKey(new Date(t)) : null;
};
const words = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function item(method: MemoryKind, record: SourceRecord, value: MemoryValue, now: Date): MemoryItem {
  return makeObservation<MemoryValue>({
    kind: 'memory', method: method as MethodKey, value, now,
    period: { from: record.day, to: record.day }, source_records: [record],
  }) as MemoryItem;
}

/** The person's memory, from what is already read. Never throws for the person's data: bad records are counted. */
export function buildMemory({ journey, goals, self, now }: MemoryInput): Memory {
  if (!journey.keeping) return { keeping: false, items: [], skipped: 0, capped: false };
  const items: MemoryItem[] = [];
  let skipped = 0;

  for (const e of journey.entries) {
    const day = dayOf(e.created_at);
    const texts = TEXT_FIELDS.filter(([f]) => words(e[f]) !== null);
    const hasMeasure = e.followup_status === 'MEASURED' && num(e.baseline_value) !== null && num(e.followup_value) !== null;
    if (day === null) { skipped += texts.length + (hasMeasure ? 1 : 0); continue; }
    for (const [field, kind] of texts) {
      items.push(item(kind, { kind: 'summary', id: e.id, day }, { text: e[field] as string, measure: null }, now));
    }
    if (hasMeasure) {
      const at = dayOf(e.followup_at);
      if (at === null || (e.measure_kind !== 'NUMBER' && e.measure_kind !== 'RATING_1_5') || words(e.measure_label) === null) { skipped += 1; continue; }
      items.push(item('measure', { kind: 'measure', id: e.id, day: at }, {
        text: null,
        measure: {
          label: e.measure_label as string, kind: e.measure_kind, period: e.measure_period ?? null,
          before: e.baseline_value as number, after: e.followup_value as number, stepOutcome: e.step_outcome ?? null,
        },
      }, now));
    }
  }

  for (const g of goals) {
    if (g.status === 'ARCHIVED') continue;            // put away by the person; not part of the story they keep
    const title = words(g.title);
    if (title === null) continue;
    const day = dayOf(g.created_at);
    if (day === null) { skipped += 1; continue; }
    items.push(item('goal_started', { kind: 'goal', id: g.id, day }, { text: title, measure: null }, now));
  }

  const statement = words(self?.statement);
  if (statement !== null) {
    const day = dayOf(self?.updated_at);
    if (day === null) skipped += 1;
    else items.push(item('becoming', { kind: 'self', id: 'self', day }, { text: statement, measure: null }, now));
  }

  items.sort((a, b) => {
    const da = a.source_records[0]!.day; const db = b.source_records[0]!.day;
    if (da !== db) return da < db ? 1 : -1;
    return KIND_ORDER.indexOf(a.method) - KIND_ORDER.indexOf(b.method);
  });
  return { keeping: true, items, skipped, capped: journey.entries.length >= JOURNEY_READ_CAP };
}

export function filterMemory(items: readonly MemoryItem[], filter: MemoryFilter): MemoryItem[] {
  if (filter === 'all') return [...items];
  const kinds = FILTER_KINDS[filter];
  return items.filter((i) => kinds.includes(i.method));
}
