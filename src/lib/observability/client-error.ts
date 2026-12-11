// F2 (docs/REDESIGN_ROLLOUT_DESIGN.md §7.3) — the shape of an error in the browser, never its words.
//
// Shared by the browser (lib-client/observability/clientErrors.ts builds and sends a report) and the BFF route
// (app/api/bff/client-error validates it). Pure: no fetch, no DOM.
//
// What is sent, and why nothing more:
//   · NOT the message. A message can carry what a person wrote — a JSON parse echoes its input, a failed fetch can
//     name a URL with a query — so it is never read, and the stack's first line (which repeats it) is skipped.
//   · the error's class name («TypeError», «ChunkLoadError»), letters and digits only, else «other»;
//   · up to five stack frames, each reduced to function@file:line:col — the file is the script's base name, never a
//     path, a query or a fragment; a function or file that is not a plain identifier becomes «?»;
//   · the path, each segment kept only if it is a plain lower-case word, else «:x» (an id, a name, a number);
//   · the browser's family — os, engine, Pi Browser or not — never the user-agent string (it identifies a device);
//   · which design was on the screen, and where the error was caught.
// No user id, no token, no IP is added: the route logs what the schema allows, and the schema allows only this.
import { z } from 'zod';

export const MAX_FRAMES = 5;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const FN = /^[A-Za-z0-9_$.<>]{1,60}$/;
const FILE = /^[A-Za-z0-9_.-]{1,80}$/;
const FRAME = /^(\?|[A-Za-z0-9_$.<>]{1,60})@(\?|[A-Za-z0-9_.-]{1,80}):\d{1,7}:\d{1,7}$/;
const SEGMENT = /^[a-z][a-z-]{0,29}$/;
const PATH = /^\/(?:(?:[a-z][a-z-]{0,29}|:x)(?:\/(?:[a-z][a-z-]{0,29}|:x)){0,5})?$/;

export const SOURCES = ['error', 'unhandledrejection', 'boundary'] as const;
export type ErrorSource = (typeof SOURCES)[number];

export const ClientErrorSchema = z.object({
  source: z.enum(SOURCES),
  name: z.string().regex(NAME).or(z.literal('other')),
  frames: z.array(z.string().regex(FRAME)).max(MAX_FRAMES),
  path: z.string().regex(PATH),
  design: z.enum(['new', 'other']),
  os: z.enum(['ios', 'android', 'windows', 'mac', 'linux', 'other']),
  engine: z.enum(['webkit', 'blink', 'gecko', 'other']),
  pi: z.boolean(),
}).strict();
export type ClientErrorReport = z.infer<typeof ClientErrorSchema>;

/** The error's class name, if it is a plain identifier; anything else — a thrown string, an odd name — is «other». */
export function safeName(err: unknown): string {
  try {
    const name = err instanceof Error ? err.name : '';
    return NAME.test(name) ? name : 'other';
  } catch { return 'other'; }
}

/** A script URL's base name: no origin, no path, no query, no fragment. «?» unless it is a plain file name. */
function fileOf(url: string): string {
  const noTail = url.split(/[?#]/)[0] ?? '';
  const base = noTail.slice(noTail.lastIndexOf('/') + 1);
  return FILE.test(base) ? base : '?';
}

/** V8 («    at fn (url:l:c)» / «    at url:l:c») and WebKit/Gecko («fn@url:l:c») frames, as fn@file:line:col. */
export function framesOf(stack: string | undefined): string[] {
  if (typeof stack !== 'string') return [];
  const out: string[] = [];
  for (const raw of stack.split('\n')) {
    if (out.length >= MAX_FRAMES) break;
    const line = raw.trim();
    let fn = '', loc = '';
    const v8 = /^at (?:(.*?) \()?(.*?)\)?$/.exec(line);
    const wk = /^([^@\s]*)@(.+)$/.exec(line);
    if (v8 && line.startsWith('at ')) { fn = v8[1] ?? ''; loc = v8[2] ?? ''; }
    else if (wk) { fn = wk[1] ?? ''; loc = wk[2] ?? ''; }
    else continue;   // the first line («TypeError: <message>») and anything unparsed
    const m = /^(.*):(\d{1,7}):(\d{1,7})$/.exec(loc);
    if (!m) continue;
    out.push(`${FN.test(fn) ? fn : '?'}@${fileOf(m[1] ?? '')}:${m[2] ?? ''}:${m[3] ?? ''}`);
  }
  return out;
}

/** The path, segment by segment: a plain lower-case word stays, anything else is «:x». At most six segments. */
export function safePath(pathname: string): string {
  const segs = (typeof pathname === 'string' ? pathname : '').split('/').filter(Boolean).slice(0, 6);
  return '/' + segs.map((s) => (SEGMENT.test(s) ? s : ':x')).join('/');
}

/** The browser's family from its user agent — three coarse fields, never the string itself. */
export function browserOf(ua: string): Pick<ClientErrorReport, 'os' | 'engine' | 'pi'> {
  const s = typeof ua === 'string' ? ua : '';
  const os = /iPhone|iPad|iPod/.test(s) ? 'ios' : /Android/.test(s) ? 'android' : /Windows/.test(s) ? 'windows'
    : /Macintosh|Mac OS X/.test(s) ? 'mac' : /Linux/.test(s) ? 'linux' : 'other';
  const engine = /Firefox\//.test(s) ? 'gecko' : /Chrome\/|Chromium\//.test(s) && !/iPhone|iPad|iPod/.test(s) ? 'blink'
    : /AppleWebKit\//.test(s) ? 'webkit' : 'other';
  return { os, engine, pi: /PiBrowser/i.test(s) };
}

export interface ReportContext { pathname: string; ua: string; design: 'new' | 'other' }

/** The report for one error. Never throws: a hostile error object gives «other» and no frames. */
export function buildReport(err: unknown, source: ErrorSource, ctx: ReportContext): ClientErrorReport {
  let frames: string[] = [];
  try { frames = framesOf(err instanceof Error ? err.stack : undefined); } catch { frames = []; }
  return { source, name: safeName(err), frames, path: safePath(ctx.pathname), design: ctx.design, ...browserOf(ctx.ua) };
}
