import { NextRequest, NextResponse } from 'next/server';

// Server-only proxy to tec-identity-service (Life store) through the API Gateway.
//   gateway: ${GW}/api/identity/life/* → identity-service /identity/life/*
//   auth:    the user's Bearer token (cookie) + x-internal-key. Identity is the
//            session — resolved server-side by the service from the token, never a
//            body/query param (C-106 §6 / P6). Fail closed: no session → 401.
const GW = process.env.API_GATEWAY_URL ?? '';


type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/**
 * A non-2xx answer, logged by what it means (F1, Tec-Life #155 rev. 5 §7.3). A 403 is the service refusing —
 * not an admin, or a consent that is off — and it is expected: it is written as `authorization_denied` with
 * console.info, so it stays in the logs for a security review without filling the error groups. (On Vercel
 * console.warn is an error level too, so warn would change nothing.) 401, 5xx and anything else stay errors.
 * Logging only: the status the service decided is returned unchanged by both callers.
 */
function logNotOk(status: number, method: Method, gatewayPath: string): void {
  if (status === 403) console.info('[bff/life] authorization_denied:', status, method, gatewayPath);
  else console.error('[bff/life] gateway error:', status, method, gatewayPath);
}

/**
 * Read one gateway route with the same identity rule as `forwardLife` — the
 * session token, nothing else — and hand the result back as data instead of a
 * response, for routes that put two services' answers side by side (budget,
 * cash flow). `ok: false` carries the status so the caller can say WHICH half
 * could not be read; it never invents a body.
 */
export async function readGateway(
  req: NextRequest,
  gatewayPath: string,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  if (!GW) return { ok: false, status: 503, data: null };
  const token = req.cookies.get('tec_access_token')?.value ?? '';
  if (!token) return { ok: false, status: 401, data: null };
  try {
    const res  = await fetch(`${GW}${gatewayPath}`, {
      headers: { Authorization: `Bearer ${token}`, 'x-request-id': crypto.randomUUID() },
      cache:   'no-store',
    });
    const json = await res.json().catch(() => ({})) as { data?: unknown };
    if (!res.ok) logNotOk(res.status, 'GET', gatewayPath);
    return { ok: res.ok, status: res.status, data: res.ok ? (json?.data ?? json) : null };
  } catch (err) {
    console.error('[bff/life] network error:', (err as Error).message, gatewayPath);
    return { ok: false, status: 503, data: null };
  }
}

/** Forward an authenticated Life request to the gateway, passing the response through. */
export async function forwardLife(
  req: NextRequest,
  method: Method,
  gatewayPath: string,
  body?: unknown,
): Promise<NextResponse> {
  if (!GW) return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });

  // The session token is the ONLY identity sent. identity-service verifies it
  // (HS256) and takes the owner from it; the gateway strips any caller-supplied
  // x-user-id and rewrites it from the verified token. This used to send
  // `x-user-id` read from the `tec_user` cookie — a client-controlled value the
  // gateway discarded — and `x-internal-key`, which the gateway adds itself on
  // every proxied request and which marks the caller as a SERVICE. A Life route
  // gated on ServiceActor would have been open to every signed-in user through
  // here (the Hub's campaign routes avoid the key for the same reason).
  const token = req.cookies.get('tec_access_token')?.value ?? '';
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const headers: Record<string, string> = {
    Authorization:  `Bearer ${token}`,
    'x-request-id': crypto.randomUUID(),
  };

  const init: RequestInit = { method, headers, cache: 'no-store' };
  // A JSON content type only with a JSON body: tec-life-service (Fastify) refuses an
  // EMPTY body that claims to be JSON with a 400 — every DELETE failed that way
  // (owner, 2026-10-18: "I delete the conversation and it isn't deleted").
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }

  try {
    const res  = await fetch(`${GW}${gatewayPath}`, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) logNotOk(res.status, method, gatewayPath);
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    console.error('[bff/life] network error:', (err as Error).message, gatewayPath);
    return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });
  }
}
