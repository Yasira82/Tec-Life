/**
 * Owner review of #128 (14 Dec 2026): `asList<T>` checked only that each item was an object, then cast it to T.
 * `[{}]` reached the screens as a Goal with no title, a Skill with no level, a consent row with no category.
 * Each list now parses its items field by field (useLife.ts: parseGoal, parseSkill, parseConsentEntry,
 * parseActivityEvent). An item missing a field a screen reads, or holding the wrong type, is dropped; an absent
 * nullable field reads as null. Pinned here per parser, and through the hooks: the screen gets only the good items.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { asList, asListOf } from '@/lib-client/life/shapes';
import {
  parseGoal, parseSkill, parseConsentEntry, parseActivityEvent,
  useGoals, useSkills, useConsent, useActivity,
} from '@/lib-client/life/useLife';

const respond = (body: unknown) =>
  vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ success: true, data: body }) }) as unknown as Response);
afterEach(() => vi.unstubAllGlobals());

const goal = { id: 'g1', title: 'Save', description: null, status: 'ACTIVE', target_date: null, target_amount: 10, progress: 2, area: 'MONEY', created_at: 'a', updated_at: 'b' };
const skill = { id: 's1', name: 'Design', level: 'PRACTISING', source: 'SELF_DECLARED', note: null, created_at: 'a', updated_at: 'b' };
const consent = { category: 'GOALS', granted: true, updated_at: 'a' };
const event = { id: 'e1', type: 'payment.completed', payload: { amount: 1 }, created_at: 'a' };

const without = (o: Record<string, unknown>, k: string) => { const c = { ...o }; delete c[k]; return c; };

describe('asListOf', () => {
  it('keeps what the parser accepts, drops what it refuses, and an empty list for a non-list', () => {
    const p = (o: Record<string, unknown>) => (typeof o.id === 'string' ? { id: o.id } : null);
    expect(asListOf([{ id: 'a' }, {}, null, 'x', { id: 2 }, { id: 'b' }], p)).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(asListOf({}, p)).toEqual([]);
    expect(asListOf(undefined, p)).toEqual([]);
  });
  it('asList hands back plain records (it checks no fields; it is not a typed list)', () => {
    expect(asList([{ a: 1 }, 3])).toEqual([{ a: 1 }]);
  });
});

describe('parseGoal', () => {
  it('a real goal passes as it came', () => expect(parseGoal(goal)).toEqual(goal));
  it('absent nullable fields read as null; fields the type does not name are kept', () => {
    const g = parseGoal({ id: 'g1', title: 'T', status: 'DONE', progress: 0, created_at: 'a', updated_at: 'b', measure: { kind: 'X' } });
    expect(g).toMatchObject({ description: null, target_date: null, target_amount: null, measure: { kind: 'X' } });
  });
  it.each(['id', 'title', 'status', 'progress', 'created_at', 'updated_at'])('missing %s → dropped', (k) =>
    expect(parseGoal(without(goal, k))).toBeNull());
  it.each([
    ['id', 1], ['title', null], ['status', 'PAUSED'], ['progress', '2'], ['progress', Number.NaN],
    ['description', 5], ['target_date', {}], ['target_amount', '10'], ['created_at', 0],
  ])('%s = %j → dropped', (k, v) => expect(parseGoal({ ...goal, [k]: v })).toBeNull());
  it('an area this build does not know reads as no area; the goal stays', () =>
    expect(parseGoal({ ...goal, area: 'SPACE' })).toMatchObject({ id: 'g1', area: null }));
});

describe('parseSkill', () => {
  it('a real skill passes; an absent note is null', () => {
    expect(parseSkill(skill)).toEqual(skill);
    expect(parseSkill(without(skill, 'note'))).toEqual(skill);
  });
  it.each(['id', 'name', 'level', 'source', 'created_at', 'updated_at'])('missing %s → dropped', (k) =>
    expect(parseSkill(without(skill, k))).toBeNull());
  it.each([['level', 'GURU'], ['source', 'GUESSED'], ['name', 3], ['note', 7]])('%s = %j → dropped', (k, v) =>
    expect(parseSkill({ ...skill, [k]: v })).toBeNull());
});

describe('parseConsentEntry', () => {
  it('a real row passes; never answered (null) and absent both read as null', () => {
    expect(parseConsentEntry(consent)).toEqual(consent);
    expect(parseConsentEntry(without(consent, 'updated_at'))).toEqual({ ...consent, updated_at: null });
  });
  it.each([['category', 'TELEMETRY'], ['category', undefined], ['granted', 'true'], ['granted', undefined], ['updated_at', 1]])(
    '%s = %j → dropped (no switch drawn for a state that was not read)', (k, v) =>
      expect(parseConsentEntry({ ...consent, [k]: v })).toBeNull());
});

describe('parseActivityEvent', () => {
  it('a real event passes; a payload that is not an object reads as null', () => {
    expect(parseActivityEvent(event)).toEqual(event);
    expect(parseActivityEvent({ ...event, payload: 'x' })).toEqual({ ...event, payload: null });
    expect(parseActivityEvent(without(event, 'payload'))).toEqual({ ...event, payload: null });
  });
  it.each([['id', 4], ['type', null], ['created_at', null]])('%s = %j → dropped', (k, v) =>
    expect(parseActivityEvent({ ...event, [k]: v })).toBeNull());
});

describe('the hooks hand the screen only items that parsed', () => {
  it('useGoals', async () => {
    vi.stubGlobal('fetch', respond({ goals: [{}, { ...goal, id: 2 }, goal, { ...goal, status: 'PAUSED' }] }));
    const { result } = renderHook(() => useGoals());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.goals).toEqual([goal]);
  });
  it('useSkills', async () => {
    vi.stubGlobal('fetch', respond({ skills: [{ id: 's0' }, skill, { ...skill, level: 9 }] }));
    const { result } = renderHook(() => useSkills());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.skills).toEqual([skill]);
  });
  it('useConsent', async () => {
    vi.stubGlobal('fetch', respond({ consent: [{ category: 'GOALS' }, consent, { granted: true }] }));
    const { result } = renderHook(() => useConsent());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.consent).toEqual([consent]);
  });
  it('useActivity', async () => {
    vi.stubGlobal('fetch', respond([{ id: 'e0', type: 't', created_at: null }, event, {}]));
    const { result } = renderHook(() => useActivity());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.events).toEqual([event]);
  });
});
