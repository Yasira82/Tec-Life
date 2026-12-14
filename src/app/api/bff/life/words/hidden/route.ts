import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { forwardLife } from '@/lib/bff/lifeGateway';
import { MEMORY_KINDS } from '@/lib-client/life/words';

// PUT /api/bff/life/words/hidden — «don't show this again» on one sentence (B2 §4.2). `local_day` is the
// phone's day at the tap (§3.7); tec-life-service requires it and checks its range. Only these three fields go on.
const HideSchema = z.object({
  entry_id:  z.string().min(1).max(64),
  kind:      z.enum(MEMORY_KINDS),
  local_day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function PUT(req: NextRequest) {
  const parsed = HideSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  return forwardLife(req, 'PUT', '/api/identity/life/words/hidden', parsed.data);
}
