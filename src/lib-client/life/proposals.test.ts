import { afterEach, describe, expect, it, vi } from 'vitest';
import { acceptProposal } from './proposals';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('acceptProposal persistence confirmation', () => {
  it('does not report success for an HTTP 200 response without an explicit success envelope', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { goal: { id: 'g1' } } }), { status: 200 }),
    ));

    await expect(acceptProposal({ kind: 'goal', title: 'التوبة', steps: ['خطوة أولى'] })).resolves.toBe(false);
  });

  it('does not report success when the API says success but returns no persisted goal id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { goal: {} } }), { status: 200 }),
    ));

    await expect(acceptProposal({ kind: 'goal', title: 'التوبة', steps: ['خطوة أولى'] })).resolves.toBe(false);
  });

  it('reports success when the API confirms a created goal with an id — one request, no second read', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { goal: { id: 'g1' } } }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(acceptProposal({ kind: 'goal', title: 'التوبة', steps: ['خطوة أولى'] })).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports success when the API confirms a created skill with an id — one request, no second read', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { skill: { id: 's1' } } }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(acceptProposal({ kind: 'skill', name: 'Planning' })).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a goal id where a skill was asked for is not a skill created', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { goal: { id: 'g1' } } }), { status: 201 }),
    ));

    await expect(acceptProposal({ kind: 'skill', name: 'Planning' })).resolves.toBe(false);
  });

  it('a body that is not JSON is not a confirmation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 200 })));

    await expect(acceptProposal({ kind: 'goal', title: 'التوبة', steps: [] })).resolves.toBe(false);
  });

  it('does not report success for a non-2xx response even if its body claims success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { goal: { id: 'g1' } } }), { status: 500 }),
    ));

    await expect(acceptProposal({ kind: 'goal', title: 'التوبة', steps: ['خطوة أولى'] })).resolves.toBe(false);
  });
});
