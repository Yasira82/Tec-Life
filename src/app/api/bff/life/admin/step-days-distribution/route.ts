import { NextRequest, NextResponse } from 'next/server';
import { forwardLife } from '@/lib/bff/lifeGateway';

// GET /api/bff/life/admin/step-days-distribution — the owner's reading of how many people answer their step on how
// many days (docs/C2_PATTERNS_DESIGN.md §10, D5). The service decides who is an admin, from the verified token; a
// person gets 403. The report takes NO parameters: any query string is refused here (400) and nothing is forwarded,
// so no filter can narrow it down to one person. The service's 503 (a deletion is open) is passed on as it is.
export async function GET(req: NextRequest) {
  if (req.nextUrl.search) return NextResponse.json({ error: 'This report takes no parameters' }, { status: 400 });
  return forwardLife(req, 'GET', '/api/identity/life/admin/step-days-distribution');
}
