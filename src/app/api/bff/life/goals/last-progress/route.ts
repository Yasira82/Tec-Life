import { NextRequest } from 'next/server';
import { forwardLife } from '@/lib/bff/lifeGateway';

// GET /api/bff/life/goals/last-progress — for each of the person's goals, the instant of its last logged STEP
// (corrections excluded), or null (C1-advanced, docs/C1_ADVANCED_DESIGN.md §2). Read only; the owner is the session.
export async function GET(req: NextRequest) {
  return forwardLife(req, 'GET', '/api/identity/life/goals/last-progress');
}
