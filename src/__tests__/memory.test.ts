/**
 * B1 — Life Memory, the logic (plan §4 B1 acceptance): date order with a source per item; JOURNEY off → no
 * data; a deleted summary disappears; the 500 cap; the filter; obstacles marked as such; words exactly as
 * written; every item an Observation of C0.
 */
import { describe, it, expect } from 'vitest';
import { buildMemory, filterMemory } from '@/lib/life/memory';
import type { Journey, JourneyEntry } from '@/lib-client/life/journey';
import { JOURNEY_READ_CAP } from '@/lib/life/deletion-count';

const NOW = new Date('2026-11-29T12:00:00');
const at = (day: string) => new Date(`${day}T10:00:00`).toISOString();
const entry = (id: string, day: string, o: Partial<JourneyEntry> = {}): JourneyEntry =>
  ({ id, problem: 'p', understanding: 'u', step: null, step_outcome: null, created_at: at(day), ...o });
const journey = (entries: JourneyEntry[], keeping = true): Journey => ({ keeping, entries });
const goal = (id: string, title: string, day: string, status = 'ACTIVE') => ({ id, title, created_at: at(day), status });

const RICH = journey([
  entry('e1', '2026-11-12', { helped: 'أمشي بعد الغدا مباشرة، قبل ما أمسك الموبايل.', triggers: 'لما أكون زهقان بليل.' }),
  entry('e2', '2026-11-26', {
    step_outcome: 'PARTLY', measure_kind: 'NUMBER', measure_label: 'السجاير في اليوم', measure_period: 'DAY',
    baseline_value: 15, baseline_at: at('2026-11-20'), followup_value: 9, followup_at: at('2026-11-26'), followup_status: 'MEASURED',
  }),
  entry('e3', '2026-10-28', { practice: 'تقسيم المهمة لخطوات صغيرة خلّاني أكمّل.', tried: 'منعت نفسي فجأة', reason: 'عشان ولادي', words: 'أنا أقدر' }),
]);
const SELF = { statement: 'أنا بقيت شخص بيتحكم في وقته، مش الموبايل.', updated_at: at('2026-11-04') };
const GOALS = [goal('g1', 'أقلّل السجاير', '2026-11-02'), goal('g2', 'Old goal', '2026-10-01', 'ARCHIVED')];

const build = (o: Partial<Parameters<typeof buildMemory>[0]> = {}) => buildMemory({ journey: RICH, goals: GOALS, self: SELF, now: NOW, ...o });

describe('what the memory holds', () => {
  it('newest first, each item with its day and its source record', () => {
    const m = build();
    expect(m.keeping).toBe(true);
    expect(m.items.map((i) => [i.source_records[0]!.day, i.method, i.source_records[0]!.kind, i.source_records[0]!.id])).toEqual([
      ['2026-11-26', 'measure', 'measure', 'e2'],
      ['2026-11-12', 'helped', 'summary', 'e1'],
      ['2026-11-12', 'obstacle', 'summary', 'e1'],
      ['2026-11-04', 'becoming', 'self', 'self'],
      ['2026-11-02', 'goal_started', 'goal', 'g1'],
      ['2026-10-28', 'practice', 'summary', 'e3'],
      ['2026-10-28', 'words', 'summary', 'e3'],
      ['2026-10-28', 'reason', 'summary', 'e3'],
      ['2026-10-28', 'tried', 'summary', 'e3'],
    ]);
  });

  it('every item is a C0 Observation of kind memory: one record, a one-day period, no review date', () => {
    for (const i of build().items) {
      expect(i.kind).toBe('memory');
      expect(i.source_records).toHaveLength(1);
      expect(i.period).toEqual({ from: i.source_records[0]!.day, to: i.source_records[0]!.day });
      expect(i.review_at).toBeNull();
      expect(i.evidence_count).toBe(1);
    }
  });

  it('words exactly as written — inner spaces, punctuation, line breaks kept', () => {
    const odd = 'أولًا:  أنام بدري\nثانيًا… «الأكل»!  ';
    const m = build({ journey: journey([entry('x', '2026-11-20', { helped: odd })]) });
    expect(m.items[0]!.value.text).toBe(odd);
  });

  it('a measure is a memory only when BOTH values were recorded; it carries both, and the step outcome', () => {
    const m = build();
    expect(m.items[0]!.value.measure).toEqual({ label: 'السجاير في اليوم', kind: 'NUMBER', period: 'DAY', before: 15, after: 9, stepOutcome: 'PARTLY' });
    const beforeOnly = build({ journey: journey([entry('b', '2026-11-20', { measure_kind: 'NUMBER', measure_label: 'x', baseline_value: 3, baseline_at: at('2026-11-20'), followup_status: null })]) });
    expect(beforeOnly.items.some((i) => i.method === 'measure')).toBe(false);
    expect(beforeOnly.skipped).toBe(0);
  });

  it('an archived goal and an empty sentence are not memory items', () => {
    const m = build({ goals: [goal('g', '   ', '2026-11-02'), goal('h', 'x', '2026-11-03', 'ARCHIVED')], self: { statement: '  ', updated_at: at('2026-11-04') } });
    expect(m.items.some((i) => i.method === 'goal_started' || i.method === 'becoming')).toBe(false);
  });
});

describe('privacy and honesty', () => {
  it('JOURNEY off → nothing at all, goals and «I’m becoming…» included', () => {
    const m = build({ journey: journey(RICH.entries, false) });
    expect(m).toEqual({ keeping: false, items: [], skipped: 0, capped: false });
  });

  it('a deleted summary disappears: built again without it, none of its words remain', () => {
    const without = build({ journey: journey(RICH.entries.filter((e) => e.id !== 'e1')) });
    expect(without.items.some((i) => i.source_records[0]!.id === 'e1')).toBe(false);
    expect(JSON.stringify(without)).not.toContain('زهقان');
  });

  it('a record whose date cannot be read is left out and COUNTED — never silently dropped', () => {
    const m = build({
      journey: journey([entry('bad', '2026-11-20', { helped: 'a', reason: 'b' }), { ...entry('bad2', '2026-11-20', { words: 'c' }), created_at: 'not a date' }]),
      goals: [{ id: 'g', title: 't', created_at: 'nope' }], self: { statement: 's', updated_at: null },
    });
    expect(m.items.map((i) => i.method).sort()).toEqual(['helped', 'reason']);
    expect(m.skipped).toBe(3);   // the words of bad2, the goal, the sentence
  });

  it('the 500 cap is said: at the cap, older summaries may be missing', () => {
    const many = Array.from({ length: JOURNEY_READ_CAP }, (_, n) => entry(`e${n}`, '2026-11-01'));
    expect(build({ journey: journey(many) }).capped).toBe(true);
    expect(build({ journey: journey(many.slice(1)) }).capped).toBe(false);
  });

  it('does not change what it was given', () => {
    const copy = JSON.parse(JSON.stringify(RICH));
    build();
    expect(RICH).toEqual(copy);
  });
});

describe('the filter', () => {
  it.each([
    ['helped', ['helped', 'practice']],
    ['obstacles', ['obstacle', 'tried']],
    ['results', ['measure', 'goal_started']],
  ] as const)('%s shows only its kinds', (f, kinds) => {
    const shown = filterMemory(build().items, f);
    expect(shown.length).toBeGreaterThan(0);
    for (const i of shown) expect(kinds).toContain(i.method);
  });

  it('all shows everything, in the same order', () => {
    const m = build();
    expect(filterMemory(m.items, 'all')).toEqual(m.items);
  });
});
