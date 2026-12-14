import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { forwardLife } from '@/lib/bff/lifeGateway';
import { MEMORY_KINDS } from '@/lib-client/life/words';

// PUT /api/bff/life/journey/:id/memory-answer — «still useful» / «no longer useful» on one kept sentence (B2 D3).
// `local_day` is the phone's day at the tap. tec-life-service refuses turning «no longer useful» back (409):
// only «show them all again» undoes it.
const AnswerSchema = z.object({
  kind:      z.enum(MEMORY_KINDS),
  answer:    z.enum(['STILL_USEFUL', 'NO_LONGER_USEFUL']),
  local_day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = AnswerSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  return forwardLife(req, 'PUT', `/api/identity/life/journey/${encodeURIComponent(id)}/memory-answer`, parsed.data);
}
