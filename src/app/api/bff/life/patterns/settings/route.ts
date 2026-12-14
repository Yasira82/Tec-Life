import { NextRequest, NextResponse } from 'next/server';
import { forwardLife } from '@/lib/bff/lifeGateway';

// GET /api/bff/life/patterns/settings — C2 · Life Patterns (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §3.1–3.2). The owner is
// the session. The read takes NO parameter: any query string is refused here (400) and nothing is forwarded.
// The service's answer — 200, or 403 { code: DISCOVERIES_OFF | JOURNEY_OFF } — is passed on as it is.
export async function GET(req: NextRequest) {
  if (req.nextUrl.search) return NextResponse.json({ error: 'This read takes no parameters' }, { status: 400 });
  return forwardLife(req, 'GET', '/api/identity/life/patterns/settings');
}
