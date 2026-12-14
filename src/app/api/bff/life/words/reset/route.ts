import { NextRequest } from 'next/server';
import { forwardLife } from '@/lib/bff/lifeGateway';

// POST /api/bff/life/words/reset — «show them all again» (B2 §3.6, D4). NO body goes on: which kinds are reset
// is read by tec-life-service from its database, inside its lock — never a list the screen held.
export async function POST(req: NextRequest) {
  return forwardLife(req, 'POST', '/api/identity/life/words/reset', {});
}
