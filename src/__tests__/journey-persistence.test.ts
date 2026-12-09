import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepEntry } from '@/lib-client/life/journey';

afterEach(() => {
  vi.unstubAllGlobals();
});

const draft = {
  problem: 'التدخين',
  understanding: 'أريد التعامل مع الرغبة بهدوء',
  step: 'ملاحظة المحفز',
};

const created = { id: 'journey-1', ...draft, step_outcome: null, created_at: '2026-12-09T00:00:00.000Z' };

describe('keepEntry persistence confirmation', () => {
  it('returns the entry only when a fresh journey read contains the created id', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { entry: created } }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { keeping: true, entries: [created] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toMatchObject({ id: 'journey-1' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ credentials: 'include', cache: 'no-store' });
  });

  it('does not confirm a summary missing from the fresh journey read', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { entry: created } }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { keeping: true, entries: [] } }), { status: 200 })));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('does not confirm a write when the fresh journey read fails', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { entry: created } }), { status: 201 }))
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 })));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('does not confirm a successful POST without a persisted entry id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { entry: { problem: draft.problem } } }), { status: 201 }),
    ));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('retries without kept_day only for the documented kept_day validation error', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'kept_day is outside allowed range' }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { entry: created } }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { keeping: true, entries: [created] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toMatchObject({ id: 'journey-1' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    const retryBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(firstBody).toHaveProperty('kept_day');
    expect(retryBody).not.toHaveProperty('kept_day');
  });
});
