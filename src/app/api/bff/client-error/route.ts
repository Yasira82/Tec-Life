import { NextRequest, NextResponse } from 'next/server';
import { ClientErrorSchema } from '@/lib/observability/client-error';

// F2 (docs/REDESIGN_ROLLOUT_DESIGN.md §7.3): an error in a browser, as its shape only, written to the server's log —
// the one log Life can read (Vercel's runtime logs). Nothing is forwarded, nothing stored.
//
// · No session needed: an error before sign-in is one we most need to see. CSRF is the middleware's (same-origin).
// · The schema is strict (lib/observability/client-error.ts): an unknown field — a message — is refused, and a
//   refused body is never logged, only the fact.
// · Bounded: a body over 4 KB is refused unread, and one instance logs at most 60 reports a minute. Serverless
//   instances are many, so that is a cap on each, not on all — a flood is noisy, never unbounded per instance.
const MAX_BYTES = 4096;
const PER_MINUTE = 60;
let windowStart = 0;
let inWindow = 0;

const empty = (status: number) => new NextResponse(null, { status });

export async function POST(req: NextRequest) {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > MAX_BYTES) return empty(413);
  const text = await req.text().catch(() => '');
  if (text.length > MAX_BYTES) return empty(413);

  let body: unknown;
  try { body = JSON.parse(text); } catch { body = null; }
  const parsed = ClientErrorSchema.safeParse(body);
  if (!parsed.success) {
    console.warn('[life/client-error] rejected invalid');
    return empty(400);
  }

  const now = Date.now();
  if (now - windowStart >= 60_000) { windowStart = now; inWindow = 0; }
  if (inWindow >= PER_MINUTE) return empty(429);
  inWindow++;

  console.error(`[life/client-error] ${JSON.stringify(parsed.data)}`);
  return empty(204);
}
