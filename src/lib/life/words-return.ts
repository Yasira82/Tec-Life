// B2 «your words return» — the rule, pure (docs/B2_WORDS_RETURN_DESIGN.md §4.2, rev. 5, approved 30 Nov 2026).
// No fetch, no storage, no clock: «today» and the day converter are inputs, so the tests can fix both.
//
//   Stuck (D1)     the followed step's LATEST answer is «not yet», and its day is today or yesterday
//                  (the phone's calendar). A «done»/«partly» after it → not stuck.
//   The pool (D2)  the chosen kinds, in the fixed canonical order, whose field in THIS entry is non-empty,
//                  minus those hidden or answered «no longer useful» BEFORE today. A mark or answer made
//                  TODAY keeps its kind in the pool — so the pick stays on it and nothing replaces it today.
//   The pick       pool[ hash32(today + entry.id) mod pool.length ] (FNV-1a, plain concatenation); shown only if not hidden and not «no longer
//                  useful» (at any date). One per day, the same all day, nothing recorded.
//   An event's day the `local_day` the phone sent at the tap (D6). Only a row from before B2 (no local_day)
//                  falls back to its timestamp in the phone's CURRENT zone.
//   Unknown is no  every read is required; the caller passes null for anything it could not read, and gets null.
import type { JourneyEntry } from '@/lib-client/life/journey';
import { MEMORY_KINDS, KIND_FIELD, type MemoryKind, type WordsSettings, type MemoryAnswers } from '@/lib-client/life/words';
import { localDayKey, shiftDay } from './step-week';

export type DayOf = (iso: string) => string;
/** The phone's own calendar day of an instant. */
export const deviceDayOf: DayOf = (iso) => localDayKey(new Date(iso));

/** D1. `days` are the step answers as stored (the phone's day keys). */
export function isStuck(days: JourneyEntry['days'], today: string): boolean {
  const valid = (days ?? []).filter((d) => d && typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day));
  if (valid.length === 0) return false;
  const latest = valid.reduce((a, b) => (b.day > a.day ? b : a));
  return latest.answer === 'NOT_YET' && (latest.day === today || latest.day === shiftDay(today, -1));
}

/** FNV-1a, 32-bit — a fixed, dependency-free hash; the same input always gives the same pick. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** The pick's index, exactly as §4.2 writes it: hash(localDay + entry.id) mod pool.length — plain concatenation. */
export const pickIndex = (today: string, entryId: string, poolLength: number): number => hash32(today + entryId) % poolLength;

export interface WordsPick { entryId: string; kind: MemoryKind; text: string; createdAt: string }

interface Marks { hiddenDay: Map<MemoryKind, string>; noLongerDay: Map<MemoryKind, string>; still: Set<MemoryKind> }

function marksFor(entryId: string, settings: WordsSettings, answers: MemoryAnswers, dayOf: DayOf): Marks {
  const hiddenDay = new Map<MemoryKind, string>(), noLongerDay = new Map<MemoryKind, string>(), still = new Set<MemoryKind>();
  for (const h of settings.hidden) if (h.entry_id === entryId) hiddenDay.set(h.kind, h.local_day ?? dayOf(h.created_at));
  for (const a of answers.answers) {
    if (a.entry_id !== entryId) continue;
    if (a.answer === 'NO_LONGER_USEFUL') noLongerDay.set(a.kind, a.local_day ?? dayOf(a.updated_at));
    else still.add(a.kind);
  }
  return { hiddenDay, noLongerDay, still };
}

/** The day's pool for one entry (D2). Exported for tests. */
export function pool(entry: JourneyEntry, settings: WordsSettings, answers: MemoryAnswers, today: string, dayOf: DayOf = deviceDayOf): MemoryKind[] {
  const m = marksFor(entry.id, settings, answers, dayOf);
  const before = (d: string | undefined) => d !== undefined && d < today;
  return MEMORY_KINDS.filter((k) => settings.kinds.includes(k)
    && typeof entry[KIND_FIELD[k]] === 'string' && (entry[KIND_FIELD[k]] as string).trim() !== ''
    && !before(m.hiddenDay.get(k)) && !before(m.noLongerDay.get(k)));
}

/**
 * The sentence to show on Today, or null. Every input is required: `null` for anything that could not be read
 * (or is still loading) → null. `entry` is the followed step's entry (`followedStep`), or null.
 */
export function wordsToday(args: {
  journeyKept: boolean | null;
  entry: JourneyEntry | null;
  settings: WordsSettings | null;
  answers: MemoryAnswers | null;
  today: string;
  dayOf?: DayOf;
}): (WordsPick & { still: boolean }) | null {
  const { journeyKept, entry, settings, answers, today, dayOf = deviceDayOf } = args;
  if (journeyKept !== true || !entry || !settings || !answers) return null;
  if (!settings.granted || !answers.keeping) return null;
  if (!isStuck(entry.days, today)) return null;
  const p = pool(entry, settings, answers, today, dayOf);
  if (p.length === 0) return null;
  const kind = p[pickIndex(today, entry.id, p.length)]!;
  const m = marksFor(entry.id, settings, answers, dayOf);
  if (m.hiddenDay.has(kind) || m.noLongerDay.has(kind)) return null;     // hidden today → nothing, no substitute
  // Verbatim: the field exactly as stored — no trim, no rewording.
  return { entryId: entry.id, kind, text: entry[KIND_FIELD[kind]] as string, createdAt: entry.created_at, still: m.still.has(kind) };
}

/** D4's count: hidden marks + «no longer useful» answers of the CHOSEN kinds — what «show them all again» resets. */
export function resettableCount(settings: WordsSettings | null, answers: MemoryAnswers | null): number | null {
  if (!settings || !answers) return null;
  if (!settings.granted) return 0;
  const chosen = (k: MemoryKind) => settings.kinds.includes(k);
  return settings.hidden.filter((h) => chosen(h.kind)).length
    + answers.answers.filter((a) => a.answer === 'NO_LONGER_USEFUL' && chosen(a.kind)).length;
}
