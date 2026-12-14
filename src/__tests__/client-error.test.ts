import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// F2 (docs/REDESIGN_ROLLOUT_DESIGN.md §7.3): an error in the browser now reaches a log Life can read — and only its
// SHAPE does. What a person wrote can be in an error's message (a JSON parse echoes its input), so the message is
// never sent: the error's class name, a few stack frames reduced to function@file:line:col, the path with anything
// that is not a plain word masked, the browser's family, and which design was on the screen.

import {
  buildReport, framesOf, safeName, safePath, browserOf, ClientErrorSchema,
} from '@/lib/observability/client-error';

const PERSONAL = 'عندي ديون 250000 واسمي محمد';

describe('buildReport — the shape of an error, never its words', () => {
  it('drops the message, wherever it appears — the message itself and the stack\'s first line', () => {
    const err = new SyntaxError(`Unexpected token in JSON: ${PERSONAL}`);
    err.stack = `SyntaxError: Unexpected token in JSON: ${PERSONAL}\n    at parse (https://life.tecosystem.app/_next/static/chunks/app-abc123.js:1:2345)`;
    const r = buildReport(err, 'error', { pathname: '/app', ua: 'Mozilla/5.0', design: 'new' });
    expect(JSON.stringify(r)).not.toContain('250000');
    expect(JSON.stringify(r)).not.toContain('محمد');
    expect(JSON.stringify(r)).not.toContain('Unexpected');
    expect(r).toEqual({ source: 'error', name: 'SyntaxError', frames: ['parse@app-abc123.js:1:2345'], path: '/app', design: 'new', os: 'other', engine: 'other', pi: false });
    expect(ClientErrorSchema.safeParse(r).success).toBe(true);
  });

  it('a thrown string or object carries nothing but «other»', () => {
    for (const thrown of [PERSONAL, { note: PERSONAL }, null, undefined, 42]) {
      const r = buildReport(thrown, 'unhandledrejection', { pathname: '/app', ua: '', design: 'other' });
      expect(r.name).toBe('other');
      expect(r.frames).toEqual([]);
      expect(JSON.stringify(r)).not.toContain('محمد');
    }
  });

  it('never throws, even on a hostile error object', () => {
    const hostile = { get name(): string { throw new Error('x'); }, get stack(): string { throw new Error('y'); } };
    expect(() => buildReport(hostile, 'error', { pathname: '/app', ua: '', design: 'other' })).not.toThrow();
  });
});

describe('safeName', () => {
  it.each([
    [new TypeError('a'), 'TypeError'], [new RangeError('a'), 'RangeError'], [Object.assign(new Error('a'), { name: 'ChunkLoadError' }), 'ChunkLoadError'],
    [Object.assign(new Error('a'), { name: `Bad ${PERSONAL}` }), 'other'], [Object.assign(new Error('a'), { name: 'x'.repeat(41) }), 'other'],
  ])('%o → %s', (err, name) => expect(safeName(err)).toBe(name));
});

describe('framesOf — V8 and WebKit/Gecko stacks, reduced to function@file:line:col', () => {
  it('V8', () => {
    const stack = 'TypeError: boom\n    at GoalsView (https://life.tecosystem.app/_next/static/chunks/app/app/page-9f8e.js:12:345)\n    at https://life.tecosystem.app/_next/static/chunks/main-1a2b.js:7:89';
    expect(framesOf(stack)).toEqual(['GoalsView@page-9f8e.js:12:345', '?@main-1a2b.js:7:89']);
  });
  it('WebKit / Gecko (Pi Browser on iOS)', () => {
    const stack = 'logPi@https://life.tecosystem.app/_next/static/chunks/app-77.js:3:21\n@https://life.tecosystem.app/_next/static/chunks/main.js:1:5';
    expect(framesOf(stack)).toEqual(['logPi@app-77.js:3:21', '?@main.js:1:5']);
  });
  it('a query string or a fragment never reaches the file name; a strange file or function becomes «?»', () => {
    const stack = `    at fn (https://x.example/a/b.js?token=SECRET#frag:1:2)\n    at ${'weird name with spaces'} (https://x.example/${encodeURIComponent(PERSONAL)}.js:3:4)`;
    const out = framesOf(stack);
    expect(out.join(' ')).not.toContain('SECRET');
    expect(out.join(' ')).not.toContain('%');
    expect(out).toEqual(['fn@b.js:1:2', '?@?:3:4']);
  });
  it('at most five frames', () => {
    const stack = Array.from({ length: 9 }, (_, i) => `    at f${i} (https://x/a.js:${i + 1}:1)`).join('\n');
    expect(framesOf(stack)).toHaveLength(5);
  });
});

describe('safePath — plain words kept, anything else masked', () => {
  it.each([
    ['/app', '/app'], ['/', '/'], ['/app/redesign', '/app/redesign'],
    ['/app/goal/3f2a9c1e-1234', '/app/goal/:x'], ['/share/محمد', '/share/:x'], ['/u/0101234567', '/u/:x'],
  ])('%s → %s', (input, out) => expect(safePath(input)).toBe(out));
  it('at most six segments', () => expect(safePath('/a/b/c/d/e/f/g/h')).toBe('/a/b/c/d/e/f'));
});

describe('browserOf — a family, never the user-agent string', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 PiBrowser/2.0', { os: 'ios', engine: 'webkit', pi: true }],
    ['Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 PiBrowser/2.0', { os: 'android', engine: 'blink', pi: true }],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0', { os: 'windows', engine: 'gecko', pi: false }],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15', { os: 'mac', engine: 'webkit', pi: false }],
    ['', { os: 'other', engine: 'other', pi: false }],
  ])('%s', (ua, family) => expect(browserOf(ua)).toEqual(family));
});

describe('ClientErrorSchema — strict: nothing else gets through the route', () => {
  const ok = { source: 'boundary', name: 'TypeError', frames: ['f@a.js:1:2'], path: '/app', design: 'new', os: 'ios', engine: 'webkit', pi: true };
  it('accepts the shape', () => expect(ClientErrorSchema.safeParse(ok).success).toBe(true));
  it.each([
    ['an extra field (a message)', { ...ok, message: PERSONAL }],
    ['a name with spaces', { ...ok, name: 'Type Error' }],
    ['a frame with free text', { ...ok, frames: [PERSONAL] }],
    ['six frames', { ...ok, frames: Array(6).fill('f@a.js:1:2') }],
    ['a path with Arabic', { ...ok, path: '/share/محمد' }],
    ['an unknown source', { ...ok, source: 'console' }],
  ])('refuses %s', (_why, body) => expect(ClientErrorSchema.safeParse(body).success).toBe(false));
});

// ── The browser side ──────────────────────────────────────────────────────────
describe('reportClientError — at most five per page, one per distinct error, never throws', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(async () => {
    vi.resetModules();
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    document.cookie = 'tec_csrf=csrf-1';
  });
  afterEach(() => { vi.restoreAllMocks(); delete document.documentElement.dataset.lifeDesign; });

  const errAt = (line: number) => { const e = new TypeError('x'); e.stack = `TypeError: x\n    at f (https://h/a.js:${line}:1)`; return e; };

  it('posts the report, same-origin, keepalive, with the CSRF header — and only the report', async () => {
    const { reportClientError } = await import('@/lib-client/observability/clientErrors');
    document.documentElement.dataset.lifeDesign = 'new';
    reportClientError(errAt(1), 'error');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/bff/client-error');
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'same-origin' });
    expect(init.headers['x-csrf-token']).toBe('csrf-1');
    const body = JSON.parse(init.body);
    expect(ClientErrorSchema.safeParse(body).success).toBe(true);
    expect(body.design).toBe('new');
  });

  it('the same error twice is sent once; at most five different ones per page', async () => {
    const { reportClientError } = await import('@/lib-client/observability/clientErrors');
    reportClientError(errAt(1), 'error');
    reportClientError(errAt(1), 'error');
    for (let i = 2; i <= 9; i++) reportClientError(errAt(i), 'error');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('a failing network, or a fetch that throws, is swallowed — reporting never breaks the page', async () => {
    const { reportClientError } = await import('@/lib-client/observability/clientErrors');
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(() => reportClientError(errAt(1), 'error')).not.toThrow();
    globalThis.fetch = (() => { throw new Error('no fetch'); }) as unknown as typeof fetch;
    expect(() => reportClientError(errAt(2), 'error')).not.toThrow();
  });
});

describe('installClientErrorListeners — window errors and unhandled rejections, installed once', () => {
  beforeEach(() => { vi.resetModules(); globalThis.fetch = vi.fn().mockResolvedValue({ ok: true }) as unknown as typeof fetch; });

  it('an uncaught error and an unhandled rejection are each reported; a second install adds nothing', async () => {
    const { installClientErrorListeners } = await import('@/lib-client/observability/clientErrors');
    const off = installClientErrorListeners();
    const again = installClientErrorListeners();
    const e = new RangeError('x'); e.stack = 'RangeError: x\n    at g (https://h/b.js:2:3)';
    window.dispatchEvent(new ErrorEvent('error', { error: e, message: PERSONAL }));
    const rejection = new Event('unhandledrejection') as Event & { reason: unknown };
    Object.defineProperty(rejection, 'reason', { value: new TypeError('y') });
    window.dispatchEvent(rejection);
    const calls = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls.map((c) => JSON.parse(c[1].body).source)).toEqual(['error', 'unhandledrejection']);
    expect(calls.map((c) => c[1].body).join('')).not.toContain('محمد');
    off(); again();
  });
});

// ── The server side ───────────────────────────────────────────────────────────
describe('POST /api/bff/client-error — validates, logs one line of the shape, answers 204', () => {
  const ok = { source: 'error', name: 'TypeError', frames: ['f@a.js:1:2'], path: '/app', design: 'new', os: 'ios', engine: 'webkit', pi: true };
  const post = (body: string, headers: Record<string, string> = {}) =>
    new NextRequest('https://life.tecosystem.app/api/bff/client-error', { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } });
  let errors: string[]; let warns: string[];
  beforeEach(() => {
    vi.resetModules();
    errors = []; warns = [];
    vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
    vi.spyOn(console, 'warn').mockImplementation((...a: unknown[]) => { warns.push(a.map(String).join(' ')); });
  });
  afterEach(() => vi.restoreAllMocks());

  it('a valid report: 204, one error line, the report\'s fields and nothing else', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    const res = await POST(post(JSON.stringify(ok)));
    expect(res.status).toBe(204);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.startsWith('[life/client-error] ')).toBe(true);
    expect(JSON.parse((errors[0] ?? '').slice('[life/client-error] '.length))).toEqual(ok);
  });

  it('a body with a message, or any other shape: 400, and the body is never logged', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    for (const body of [JSON.stringify({ ...ok, message: PERSONAL }), `not json ${PERSONAL}`, JSON.stringify({ name: PERSONAL })]) {
      const res = await POST(post(body));
      expect(res.status).toBe(400);
    }
    expect(errors).toHaveLength(0);
    expect(warns.join('\n')).not.toContain('محمد');
    expect(warns.every((w) => w === '[life/client-error] rejected invalid')).toBe(true);
  });

  it('a body over 4 KB: 413, unread and unlogged', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    const big = JSON.stringify({ ...ok, pad: 'x'.repeat(5000) });
    expect((await POST(post(big))).status).toBe(413);
    // A declared length over the limit is refused before the body is read (Node's Request drops a hand-set
    // content-length, so this request is a stand-in with the header and a body reader that must not be called).
    const getReader = vi.fn();
    const declared = { headers: new Headers({ 'content-length': '999999' }), body: { getReader } } as unknown as NextRequest;
    expect((await POST(declared)).status).toBe(413);
    expect(getReader).not.toHaveBeenCalled();
    expect(errors).toHaveLength(0);
  });

  it('no Content-Length, an endless body: 413 once 4 KB is passed — the rest is never read (review of #162)', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    let pulled = 0; let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(c) { pulled++; c.enqueue(new Uint8Array(1024).fill(0x78)); },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    const req = { headers: new Headers(), body: endless } as unknown as NextRequest;
    expect((await POST(req)).status).toBe(413);
    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThanOrEqual(6); // 5 KB read at most, never the stream's end (it has none)
    expect(errors).toHaveLength(0);
  });

  it('past 4 KB the 413 does not wait for the cancel — a cancel that never settles still gets an answer', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    let cancelCalled = false;
    const reader = {
      read: vi.fn(async () => ({ done: false, value: new Uint8Array(5000) })),
      cancel: vi.fn(() => { cancelCalled = true; return new Promise<void>(() => { /* never settles */ }); }),
    };
    const req = { headers: new Headers(), body: { getReader: () => reader } } as unknown as NextRequest;
    const answer = await Promise.race([POST(req).then((r) => r.status), new Promise((r) => setTimeout(() => r('hung'), 1000))]);
    expect(answer).toBe(413);
    expect(cancelCalled).toBe(true);
    expect(reader.read).toHaveBeenCalledTimes(1);
  });

  it('a cancel that rejects is not an error the route throws', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    const reader = {
      read: vi.fn(async () => ({ done: false, value: new Uint8Array(5000) })),
      cancel: vi.fn(() => Promise.reject(new Error('cancel failed'))),
    };
    const req = { headers: new Headers(), body: { getReader: () => reader } } as unknown as NextRequest;
    expect((await POST(req)).status).toBe(413);
    await new Promise((r) => setTimeout(r, 0)); // an unhandled rejection would surface here
  });

  it('a stream that errors mid-body: 400, nothing logged', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    const broken = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode('{"na')); c.error(new Error('reset')); } });
    expect((await POST({ headers: new Headers(), body: broken } as unknown as NextRequest)).status).toBe(400);
    expect(errors).toHaveLength(0);
  });

  it('the limit is in bytes, not characters: 3,000 Arabic letters (6,000 bytes) are over it', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    const wide = JSON.stringify({ ...ok, pad: 'م'.repeat(3000) });
    expect(wide.length).toBeLessThan(4096);
    const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new TextEncoder().encode(wide)); c.close(); } });
    expect((await POST({ headers: new Headers(), body: stream } as unknown as NextRequest)).status).toBe(413);
  });

  it('a valid report with no Content-Length, in pieces: read whole and logged', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    const bytes = new TextEncoder().encode(JSON.stringify(ok));
    const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(bytes.slice(0, 10)); c.enqueue(bytes.slice(10)); c.close(); } });
    expect((await POST({ headers: new Headers(), body: stream } as unknown as NextRequest)).status).toBe(204);
    expect(JSON.parse((errors[0] ?? '').slice('[life/client-error] '.length))).toEqual(ok);
  });

  it('more than 60 in a minute on one instance: 429, not logged — a flood cannot fill the logs', async () => {
    const { POST } = await import('@/app/api/bff/client-error/route');
    const codes: number[] = [];
    for (let i = 0; i < 62; i++) codes.push((await POST(post(JSON.stringify(ok)))).status);
    expect(codes.filter((c) => c === 204)).toHaveLength(60);
    expect(codes.slice(60)).toEqual([429, 429]);
    expect(errors).toHaveLength(60);
  });
});
