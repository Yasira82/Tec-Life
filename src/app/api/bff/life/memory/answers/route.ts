import { NextRequest } from 'next/server';
import { forwardLife } from '@/lib/bff/lifeGateway';

// GET /api/bff/life/memory/answers — the «still useful?» answers, each with the day it was given (B2 §3.7).
export async function GET(req: NextRequest) {
  return forwardLife(req, 'GET', '/api/identity/life/memory/answers');
}
