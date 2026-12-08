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

  it('reports success only when the API confirms a created goal with an id', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { goal: { id: 'g1' } } }), { status: 201 }),
    ));

    await expect(acceptProposal({ kind: 'goal', title: 'التوبة', steps: ['خطوة أولى'] })).resolves.toBe(true);
  });

  it('does not report success for a non-2xx response even if its body claims success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { goal: { id: 'g1' } } }), { status: 500 }),
    ));

    await expect(acceptProposal({ kind: 'goal', title: 'التوبة', steps: ['خطوة أولى'] })).resolves.toBe(false);
  });
});
