import { describe, it, expect } from 'vitest';
import { isStuck, pool, wordsToday, resettableCount, hash32, pickIndex, type DayOf } from '@/lib/life/words-return';
import type { JourneyEntry } from '@/lib-client/life/journey';
import type { WordsSettings, MemoryAnswers, MemoryKind } from '@/lib-client/life/words';

// B2 «your words return» — the rule (docs/B2_WORDS_RETURN_DESIGN.md §4.2 and §6, rev. 5, approved 30 Nov 2026).

const N = '2026-11-30', N1 = '2026-12-01', N2 = '2026-12-02', Nm1 = '2026-11-29', Nm2 = '2026-11-28';
const SAID = { helped: '  a walk  after lunch ', tried: 'quitting at once', triggers: 'coffee', reason: 'my kids', practice: 'water first', words: 'أقدر أعمل حاجة واحدة' };
const entry = (over: Partial<JourneyEntry> = {}): JourneyEntry => ({
  id: 'e1', problem: 'p', understanding: 'u', step: 'one glass of water', step_outcome: null,
  created_at: '2026-11-20T10:00:00.000Z', days: [{ day: N, answer: 'NOT_YET' }], ...SAID, ...over,
});
const settings = (kinds: MemoryKind[], hidden: WordsSettings['hidden'] = []): WordsSettings => ({ granted: true, kinds, hidden });
const answers = (list: MemoryAnswers['answers'] = []): MemoryAnswers => ({ keeping: true, answers: list });
const ALL: MemoryKind[] = ['HELPED', 'TRIED', 'TRIGGERS', 'REASON', 'PRACTICE', 'WORDS'];
const base = (over: Partial<Parameters<typeof wordsToday>[0]> = {}) =>
  wordsToday({ journeyKept: true, entry: entry(), settings: settings(ALL), answers: answers(), today: N, ...over });

/** A converter for a fixed zone, standing in for «the phone's zone» in the fallback tests. */
const zoneDay = (tz: string): DayOf => (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

describe('nothing unless every condition holds (unknown is no)', () => {
  it('opt-in: not granted → nothing', () => {
    expect(base({ settings: { granted: false, kinds: ALL, hidden: [] } })).toBeNull();
  });
  it.each([['journey not kept', { journeyKept: false }], ['journey unknown', { journeyKept: null }], ['settings unread', { settings: null }],
    ['answers unread', { answers: null }], ['no followed step', { entry: null }]] as const)('%s → nothing', (_n, over) => {
    expect(base(over as never)).toBeNull();
  });
  it('no kind chosen → nothing (D5: none is pre-checked)', () => {
    expect(base({ settings: settings([]) })).toBeNull();
  });
  it('only chosen kinds; obstacles never unless chosen', () => {
    for (let d = 0; d < 40; d++) {
      const today = `2026-1${d < 20 ? '1' : '2'}-${String((d % 20) + 1).padStart(2, '0')}`;
      const p = base({ today, settings: settings(['HELPED', 'WORDS']), entry: entry({ days: [{ day: today, answer: 'NOT_YET' }] }) });
      expect(['HELPED', 'WORDS']).toContain(p!.kind);
    }
    expect(pool(entry(), settings(['HELPED', 'REASON']), answers(), N)).not.toContain('TRIGGERS');
  });
  it('only from the followed step\'s own entry — an empty field there is not taken from elsewhere', () => {
    expect(base({ settings: settings(['REASON']), entry: entry({ reason: '   ' }) })).toBeNull();
    expect(base({ settings: settings(['REASON']), entry: entry({ reason: null }) })).toBeNull();
  });
  it('verbatim: the exact string, spaces and both scripts kept', () => {
    expect(base({ settings: settings(['HELPED']) })!.text).toBe('  a walk  after lunch ');
    expect(base({ settings: settings(['WORDS']) })!.text).toBe('أقدر أعمل حاجة واحدة');
  });
  it('a deleted summary (no followed entry) or a withdrawn consent → nothing, the same day', () => {
    expect(base()).not.toBeNull();
    expect(base({ entry: null })).toBeNull();
    expect(base({ settings: { granted: false, kinds: [], hidden: [] } })).toBeNull();
  });
});

describe('stuck (D1)', () => {
  it.each([
    ['«not yet» today', [{ day: N, answer: 'NOT_YET' }], true],
    ['«not yet» yesterday', [{ day: Nm1, answer: 'NOT_YET' }], true],
    ['«not yet» two days ago', [{ day: Nm2, answer: 'NOT_YET' }], false],
    ['«not yet» yesterday, then «done» today', [{ day: Nm1, answer: 'NOT_YET' }, { day: N, answer: 'DONE' }], false],
    ['«partly» today', [{ day: N, answer: 'PARTLY' }], false],
    ['no answer', [], false],
  ] as const)('%s → %s', (_n, days, stuck) => {
    expect(isStuck(days as never, N)).toBe(stuck);
  });
  it('the day is the phone\'s key, compared as a calendar day (no clock hours)', () => {
    expect(isStuck([{ day: '2026-12-31', answer: 'NOT_YET' }], '2027-01-01')).toBe(true);
    expect(isStuck([{ day: '2026-02-28', answer: 'NOT_YET' }], '2026-03-01')).toBe(true);
  });
});

describe('the day\'s pick (D2) — one a day, never a substitute', () => {
  it('the same pick all day for the same records', () => {
    expect(base()!.kind).toBe(base()!.kind);
  });
  it('a different day draws again: over 60 days every kind in the pool is picked', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const d = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
      seen.add(base({ today: d, entry: entry({ days: [{ day: d, answer: 'NOT_YET' }] }) })!.kind);
    }
    expect([...seen].sort()).toEqual([...ALL].sort());
  });
  it('the pick hidden TODAY → nothing shown, and no other sentence of the pool that day', () => {
    const k = base()!.kind;
    expect(base({ settings: settings(ALL, [{ entry_id: 'e1', kind: k, local_day: N, created_at: '2026-11-30T08:00:00Z' }]) })).toBeNull();
  });
  it('the pick answered «no longer useful» TODAY → the same', () => {
    const k = base()!.kind;
    expect(base({ answers: answers([{ entry_id: 'e1', kind: k, answer: 'NO_LONGER_USEFUL', local_day: N, updated_at: '2026-11-30T08:00:00Z' }]) })).toBeNull();
  });
  it('a sentence hidden YESTERDAY is out of today\'s pool', () => {
    expect(pool(entry(), settings(ALL, [{ entry_id: 'e1', kind: 'TRIED', local_day: Nm1, created_at: 'x' }]), answers(), N)).not.toContain('TRIED');
  });
  it('a new step answer during the day does not change the pick', () => {
    const k = base()!.kind;
    expect(base({ entry: entry({ days: [{ day: Nm1, answer: 'NOT_YET' }, { day: N, answer: 'NOT_YET' }] }) })!.kind).toBe(k);
  });
  it('«still useful» is shown as answered and keeps returning', () => {
    const k = base()!.kind;
    const p = base({ answers: answers([{ entry_id: 'e1', kind: k, answer: 'STILL_USEFUL', local_day: Nm1, updated_at: 'x' }]) });
    expect(p).toMatchObject({ kind: k, still: true });
  });
  it('marks of another entry do not touch this one', () => {
    const k = base()!.kind;
    expect(base({ settings: settings(ALL, [{ entry_id: 'other', kind: k, local_day: N, created_at: 'x' }]) })!.kind).toBe(k);
  });
  // Fixed known answers (owner review of #148: «a fixed expected value, not the function against itself»).
  it('hash32 is FNV-1a 32-bit: the published test vectors', () => {
    expect(hash32('')).toBe(0x811c9dc5);
    expect(hash32('a')).toBe(0xe40c292c);
  });
  it('the pick is exactly §4.2\'s hash(localDay + entry.id) mod pool.length — plain concatenation, no separator', () => {
    expect(hash32('2026-11-30e1')).toBe(2001990358);
    expect(pickIndex('2026-11-30', 'e1', 6)).toBe(4);
    expect(pickIndex('2026-11-30', 'e1', 6)).toBe(hash32('2026-11-30' + 'e1') % 6);
    // With all six chosen (canonical order HELPED, TRIED, TRIGGERS, REASON, PRACTICE, WORDS) → index 4.
    expect(base()!.kind).toBe('PRACTICE');
  });
});

describe('the local midnight (owner, rev. 2) — the stored local_day, in UTC+3', () => {
  // 23:58 local on N in UTC+3 = 20:58Z on N; 00:30 local on N+1 = 21:30Z on N (UTC still N).
  const at2358 = '2026-11-30T20:58:00.000Z', at0030 = '2026-11-30T21:30:00.000Z';
  it('hidden at 23:58 local on N: in N\'s pool (nothing replaces it), out of N+1\'s', () => {
    const s = settings(ALL, [{ entry_id: 'e1', kind: 'TRIED', local_day: N, created_at: at2358 }]);
    expect(pool(entry(), s, answers(), N)).toContain('TRIED');
    expect(pool(entry(), s, answers(), N1)).not.toContain('TRIED');
  });
  it('hidden at 00:30 local on N+1 (UTC still N): it is N+1\'s event — in N+1\'s pool, out of N+2\'s', () => {
    const s = settings(ALL, [{ entry_id: 'e1', kind: 'TRIED', local_day: N1, created_at: at0030 }]);
    expect(pool(entry(), s, answers(), N1)).toContain('TRIED');
    expect(pool(entry(), s, answers(), N2)).not.toContain('TRIED');
  });
  it('the same two cases for «no longer useful»', () => {
    const a1 = answers([{ entry_id: 'e1', kind: 'REASON', answer: 'NO_LONGER_USEFUL', local_day: N, updated_at: at2358 }]);
    expect(pool(entry(), settings(ALL), a1, N)).toContain('REASON');
    expect(pool(entry(), settings(ALL), a1, N1)).not.toContain('REASON');
    const a2 = answers([{ entry_id: 'e1', kind: 'REASON', answer: 'NO_LONGER_USEFUL', local_day: N1, updated_at: at0030 }]);
    expect(pool(entry(), settings(ALL), a2, N1)).toContain('REASON');
    expect(pool(entry(), settings(ALL), a2, N2)).not.toContain('REASON');
  });
});

describe('a change of time zone (D6)', () => {
  it('a stored local_day never moves: the pool and the pick are the same under any phone zone', () => {
    const s = settings(ALL, [{ entry_id: 'e1', kind: 'TRIED', local_day: N, created_at: '2026-11-30T20:58:00.000Z' }]);
    for (const tz of ['Asia/Riyadh', 'America/New_York', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
      expect(pool(entry(), s, answers(), N1, zoneDay(tz))).not.toContain('TRIED');
      expect(wordsToday({ journeyKept: true, entry: entry({ days: [{ day: N1, answer: 'NOT_YET' }] }), settings: s, answers: answers(), today: N1, dayOf: zoneDay(tz) })!.kind)
        .toBe(wordsToday({ journeyKept: true, entry: entry({ days: [{ day: N1, answer: 'NOT_YET' }] }), settings: s, answers: answers(), today: N1, dayOf: zoneDay('UTC') })!.kind);
    }
  });
  it('only a row from before B2 (no local_day) uses the phone\'s current zone — the one case a zone can move', () => {
    const s = settings(ALL, [{ entry_id: 'e1', kind: 'TRIED', local_day: null, created_at: '2026-11-30T21:30:00.000Z' }]);
    expect(pool(entry(), s, answers(), N1, zoneDay('Asia/Riyadh'))).toContain('TRIED');          // N+1 there: today
    expect(pool(entry(), s, answers(), N1, zoneDay('America/New_York'))).not.toContain('TRIED'); // N there: before
  });
});

describe('«show them all again» count (D4)', () => {
  it('marks and «no longer useful» of the CHOSEN kinds only; «still useful» not counted', () => {
    const s = settings(['HELPED'], [
      { entry_id: 'e1', kind: 'HELPED', local_day: N, created_at: 'x' },
      { entry_id: 'e1', kind: 'TRIGGERS', local_day: N, created_at: 'x' },
    ]);
    const a = answers([
      { entry_id: 'e2', kind: 'HELPED', answer: 'NO_LONGER_USEFUL', local_day: N, updated_at: 'x' },
      { entry_id: 'e3', kind: 'HELPED', answer: 'STILL_USEFUL', local_day: N, updated_at: 'x' },
      { entry_id: 'e1', kind: 'WORDS', answer: 'NO_LONGER_USEFUL', local_day: N, updated_at: 'x' },
    ]);
    expect(resettableCount(s, a)).toBe(2);
  });
  it('unread → unknown (null), never 0', () => {
    expect(resettableCount(null, answers())).toBeNull();
    expect(resettableCount(settings(ALL), null)).toBeNull();
  });
});
