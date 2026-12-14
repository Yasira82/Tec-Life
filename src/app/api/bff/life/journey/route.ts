import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { forwardLife } from '@/lib/bff/lifeGateway';
import { FEELINGS } from '@/lib-client/life/journey';

// GET  /api/bff/life/journey — the caller's own kept summaries, and whether keeping is on.
// POST /api/bff/life/journey — keep ONE summary the person read, edited and confirmed.
//
// Life memory v1 (owner, 2026-10-17). Only the summary's fields are forwarded: never a
// conversation, never an owner. tec-life-service refuses the POST unless the person
// has turned keeping (JOURNEY) on, and takes the owner from the session token.
const EntrySchema = z.object({
  problem:       z.string().trim().min(1).max(300),
  understanding: z.string().trim().min(1).max(800),
  step:          z.string().trim().max(300).nullable().optional(),
  // Personal memory (owner, 2026-10-23) — each optional, each confirmed by the person.
  tried:         z.string().trim().max(300).nullable().optional(),
  helped:        z.string().trim().max(300).nullable().optional(),
  triggers:      z.string().trim().max(300).nullable().optional(),
  reason:        z.string().trim().max(300).nullable().optional(),
  practice:      z.string().trim().max(300).nullable().optional(),
  words:         z.string().trim().max(300).nullable().optional(),
  // Chosen by the person from a closed list — never free text, never inferred.
  feeling_start: z.enum(FEELINGS).nullable().optional(),
  feeling_end:   z.enum(FEELINGS).nullable().optional(),
  // C2 D7 (docs/C2_PATTERNS_DESIGN.md §4.1): the phone's day when the summary is kept. Optional; the service
  // checks it against its own date (±1 day). Never an owner, never a time zone.
  kept_day:      z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export async function GET(req: NextRequest) {
  return forwardLife(req, 'GET', '/api/identity/life/journey');
}

export async function POST(req: NextRequest) {
  const parsed = EntrySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'VALIDATION_ERROR' }, { status: 400 });
  const { problem, understanding, step, kept_day, ...rest } = parsed.data;
  // Only the memory fields the person filled travel; an empty one is not sent.
  const memory = Object.fromEntries(Object.entries(rest).filter(([, v]) => v));
  return forwardLife(req, 'POST', '/api/identity/life/journey', { problem, understanding, step: step || null, ...memory, ...(kept_day ? { kept_day } : {}) });
}
