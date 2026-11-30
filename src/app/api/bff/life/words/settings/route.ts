import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { forwardLife } from '@/lib/bff/lifeGateway';
import { MEMORY_KINDS } from '@/lib-client/life/words';

// GET/PUT /api/bff/life/words/settings — «your words return» (B2, docs/B2_WORDS_RETURN_DESIGN.md §4.1):
// whether it is on (`granted`), the kinds the person chose, and the hidden marks with their day. No route
// returns a sentence: the words are read from the journey every time. The owner is the session.
const SettingsSchema = z.object({ kinds: z.array(z.enum(MEMORY_KINDS)).max(MEMORY_KINDS.length) });

export async function GET(req: NextRequest) {
  return forwardLife(req, 'GET', '/api/identity/life/words/settings');
}

export async function PUT(req: NextRequest) {
  const parsed = SettingsSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  return forwardLife(req, 'PUT', '/api/identity/life/words/settings', { kinds: parsed.data.kinds });
}
