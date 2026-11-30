// B2 «your words return» — the browser side (docs/B2_WORDS_RETURN_DESIGN.md §4). Every call goes to Life's own
// BFF with the session cookie; the owner is the session, never a field sent from here. No call here returns
// or sends a sentence: the sentence is read from the journey every time, so a deleted summary or a withdrawn
// consent takes it away at once.

/** The six kinds, in the fixed canonical order the day's pick walks (§4.2). Names as tec-life-service has them. */
export const MEMORY_KINDS = ['HELPED', 'TRIED', 'TRIGGERS', 'REASON', 'PRACTICE', 'WORDS'] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

/** The journey-entry field each kind names. */
export const KIND_FIELD: Record<MemoryKind, 'helped' | 'tried' | 'triggers' | 'reason' | 'practice' | 'words'> = {
  HELPED: 'helped', TRIED: 'tried', TRIGGERS: 'triggers', REASON: 'reason', PRACTICE: 'practice', WORDS: 'words',
};

export type MemoryAnswerValue = 'STILL_USEFUL' | 'NO_LONGER_USEFUL';

export interface HiddenMark { entry_id: string; kind: MemoryKind; local_day: string | null; created_at: string }
export interface WordsSettings { granted: boolean; kinds: MemoryKind[]; hidden: HiddenMark[] }
export interface MemoryAnswer { entry_id: string; kind: MemoryKind; answer: MemoryAnswerValue; local_day: string | null; updated_at: string }
export interface MemoryAnswers { keeping: boolean; answers: MemoryAnswer[] }

const json = { 'Content-Type': 'application/json' };
const isKind = (v: unknown): v is MemoryKind => typeof v === 'string' && (MEMORY_KINDS as readonly string[]).includes(v);
const isDay = (v: unknown): v is string | null => v === null || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));

/** null = could not be read (the screen shows nothing — unknown is no). A malformed row makes the whole read unknown. */
export async function readWordsSettings(): Promise<WordsSettings | null> {
  try {
    const res = await fetch('/api/bff/life/words/settings', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const d = ((await res.json()) as { data?: Partial<WordsSettings> })?.data;
    if (!d || typeof d.granted !== 'boolean' || !Array.isArray(d.kinds) || !Array.isArray(d.hidden)) return null;
    if (!d.kinds.every(isKind)) return null;
    const ok = d.hidden.every((h) => h && typeof h.entry_id === 'string' && isKind(h.kind) && isDay(h.local_day ?? null) && typeof h.created_at === 'string');
    if (!ok) return null;
    return { granted: d.granted, kinds: d.kinds, hidden: d.hidden.map((h) => ({ ...h, local_day: h.local_day ?? null })) };
  } catch { return null; }
}

export async function readMemoryAnswers(): Promise<MemoryAnswers | null> {
  try {
    const res = await fetch('/api/bff/life/memory/answers', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const d = ((await res.json()) as { data?: Partial<MemoryAnswers> })?.data;
    if (!d || typeof d.keeping !== 'boolean' || !Array.isArray(d.answers)) return null;
    const ok = d.answers.every((a) => a && typeof a.entry_id === 'string' && isKind(a.kind)
      && (a.answer === 'STILL_USEFUL' || a.answer === 'NO_LONGER_USEFUL') && isDay(a.local_day ?? null) && typeof a.updated_at === 'string');
    if (!ok) return null;
    return { keeping: d.keeping, answers: d.answers.map((a) => ({ ...a, local_day: a.local_day ?? null })) };
  } catch { return null; }
}

async function send(url: string, method: 'PUT' | 'POST', body: unknown): Promise<boolean> {
  try {
    const res = await fetch(url, { method, credentials: 'include', headers: json, body: JSON.stringify(body) });
    return res.ok;
  } catch { return false; }
}

/** Turning it on or off is the consent itself (written through /consent, audited and ledgered there). */
export const setWordsReturn = (on: boolean) => send('/api/bff/life/consent', 'PUT', { consent: { WORDS_RETURN: on } });
export const setWordsKinds = (kinds: MemoryKind[]) => send('/api/bff/life/words/settings', 'PUT', { kinds });
/** `localDay` is the phone's day at the tap (§3.7) — the day the event happened, never re-derived later. */
export const hideSentence = (entryId: string, kind: MemoryKind, localDay: string) =>
  send('/api/bff/life/words/hidden', 'PUT', { entry_id: entryId, kind, local_day: localDay });
export const answerSentence = (entryId: string, kind: MemoryKind, answer: MemoryAnswerValue, localDay: string) =>
  send(`/api/bff/life/journey/${encodeURIComponent(entryId)}/memory-answer`, 'PUT', { kind, answer, local_day: localDay });
/** «Show them all again»: no body — the service reads the chosen kinds itself (§3.6). */
export const resetWords = () => send('/api/bff/life/words/reset', 'POST', {});
