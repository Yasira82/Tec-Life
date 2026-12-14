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
  it('returns the entry the service created — one request, no second read', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { entry: created } }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toMatchObject({ id: 'journey-1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('success: false is not kept, even with an entry id (re-review of #161)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, data: { entry: created } }), { status: 201 })));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('no success field is not kept, even with an entry id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { entry: created } }), { status: 201 })));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('a body that is not JSON is not a confirmation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 201 })));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('a refused write is not kept', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, data: { entry: created } }), { status: 503 })));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('does not confirm a successful POST without a persisted entry id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { entry: { problem: draft.problem } } }), { status: 201 }),
    ));

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toBeNull();
  });

  it('retries without kept_day only for the documented kept_day validation error', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'kept_day is outside allowed range' }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { entry: created } }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(keepEntry(draft, new Date('2026-12-09T12:00:00.000Z'))).resolves.toMatchObject({ id: 'journey-1' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    const retryBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(firstBody).toHaveProperty('kept_day');
    expect(retryBody).not.toHaveProperty('kept_day');
  });
});
