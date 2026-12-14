'use client';

// B2 «your words return» in Me (docs/B2_WORDS_RETURN_DESIGN.md §4.1, §4.4 — rev. 5, approved 30 Nov 2026).
// A section of its own, NOT inside «What TEC AI may read»: TEC AI never reads it.
//
//   The switch      read from GET /words/settings (`granted`), written through PUT /consent { WORDS_RETURN }.
//                   Turning it off asks once and says what goes (the choices and the hidden marks — never a
//                   summary, never a sentence).
//   The kinds       none checked when first turned on (D5); obstacles never unless the person checks them.
//   The reset (D4)  a count, never a list of the sentences; «show them all again» asks first, calls
//                   POST /words/reset (no body), and on a failure says nothing was changed.
// Every state shown is the server's: after any write the section reads again. A read that fails says so with
// a retry; it never draws a switch it could not read.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { C, errorA } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { meCopy } from '@/lib/life/me-copy';
import { fill } from '@/lib/life/today-copy';
import { localDigits } from '@/lib/life/digits';
import { wordsCopy, kindName } from '@/lib/life/words-copy';
import { resettableCount } from '@/lib/life/words-return';
import {
  MEMORY_KINDS, readWordsSettings, readMemoryAnswers, setWordsReturn, setWordsKinds, resetWords,
  type MemoryKind, type WordsSettings, type MemoryAnswers,
} from '@/lib-client/life/words';
import { Switch } from './MePrivacy';

type State = { phase: 'loading' } | { phase: 'failed' } | { phase: 'ok'; settings: WordsSettings; answers: MemoryAnswers };

const card: CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 };
const quiet = (danger = false): CSSProperties => ({
  minHeight: 44, padding: '0 14px', borderRadius: 12, fontSize: 14, cursor: 'pointer', background: 'transparent',
  border: `1px solid ${danger ? errorA(0.5) : C.border}`, color: danger ? C.error : C.text,
});
const note: CSSProperties = { margin: 0, fontSize: 12.5, color: C.subtext, lineHeight: 1.55 };

export function MeWords() {
  const { locale } = useTranslation();
  const w = wordsCopy(locale);
  const m = meCopy(locale);
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'save' | 'reset' | null>(null);
  const [confirm, setConfirm] = useState<'off' | 'reset' | null>(null);

  // Only the newest read may write the screen (a read started before a change must not undo it).
  const asked = useRef(0);
  const load = useCallback(async () => {
    const n = ++asked.current;
    const [settings, answers] = await Promise.all([readWordsSettings(), readMemoryAnswers()]);
    if (n !== asked.current) return;
    setState(settings && answers ? { phase: 'ok', settings, answers } : { phase: 'failed' });
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (write: () => Promise<boolean>, kind: 'save' | 'reset') => {
    setBusy(true); setError(null);
    const ok = await write();
    setBusy(false);
    if (!ok) setError(kind);
    else setConfirm(null);
    await load();                                           // the server's truth, either way
  };

  if (state.phase === 'loading') return <div aria-busy="true" data-testid="me-words" style={{ ...card, height: 120, opacity: 0.6 }} />;
  if (state.phase === 'failed') {
    return (
      <section data-testid="me-words" role="alert" style={card}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.text }}>{w.title}</h2>
        <p style={{ margin: 0, fontSize: 14, color: C.text }}>{m.loadFailed}</p>
        <button type="button" onClick={() => { setState({ phase: 'loading' }); void load(); }} style={{ ...quiet(), alignSelf: 'flex-start' }}>{m.retry}</button>
      </section>
    );
  }

  const { settings, answers } = state;
  const on = settings.granted;
  const count = resettableCount(settings, answers) ?? 0;
  const toggleKind = (k: MemoryKind) => {
    const next = settings.kinds.includes(k) ? settings.kinds.filter((x) => x !== k) : MEMORY_KINDS.filter((x) => x === k || settings.kinds.includes(x));
    void run(() => setWordsKinds(next), 'save');
  };

  return (
    <section data-testid="me-words" aria-labelledby="me-words-h" style={card}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 id="me-words-h" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.text }}>{w.title}</h2>
          <p style={{ ...note, marginTop: 4 }}>{w.desc}</p>
        </div>
        <Switch on={on} disabled={busy || !!confirm} label={w.title}
          onChange={(v) => { if (v) void run(() => setWordsReturn(true), 'save'); else setConfirm('off'); }} />
      </div>

      {!answers.keeping && <p data-testid="words-needs-journey" style={{ ...note, color: C.gold }}>{fill(w.needsJourney, { k: m.keepJourney })}</p>}

      {confirm === 'off' && (
        <div role="alert" data-testid="words-confirm-off" style={{ padding: 10, borderRadius: 12, background: errorA(0.06), border: `1px solid ${errorA(0.3)}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 13.5, color: C.text, lineHeight: 1.5 }}>{w.offConfirm}</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" disabled={busy} onClick={() => void run(() => setWordsReturn(false), 'save')} style={quiet(true)}>{w.offDo}</button>
            <button type="button" disabled={busy} onClick={() => setConfirm(null)} style={quiet()}>{w.offKeep}</button>
          </div>
        </div>
      )}

      {on && (
        <>
          <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <legend style={{ fontSize: 13.5, fontWeight: 700, color: C.text, marginBottom: 4 }}>{w.choose}</legend>
            {MEMORY_KINDS.map((k) => (
              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14, color: C.text, cursor: 'pointer' }}>
                <input type="checkbox" data-testid={`words-kind-${k}`} checked={settings.kinds.includes(k)} disabled={busy}
                  onChange={() => toggleKind(k)} style={{ width: 20, height: 20, accentColor: C.gold }} />
                {kindName(locale, k)}
              </label>
            ))}
          </fieldset>
          {settings.kinds.length === 0 && <p data-testid="words-none-chosen" style={note}>{w.noneChosen}</p>}
          <p style={note}>{w.changesNow}</p>

          {count > 0 && (
            <div data-testid="words-hidden" style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: `1px solid ${C.border}`, paddingTop: 10 }}>
              <span style={{ fontSize: 13.5, color: C.text }}>{fill(w.hidden, { n: localDigits(locale, count) })}</span>
              {confirm === 'reset' ? (
                <div role="alert" data-testid="words-confirm-reset" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ fontSize: 13.5, color: C.text, lineHeight: 1.5 }}>{w.resetConfirm}</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" disabled={busy} onClick={() => void run(resetWords, 'reset')} style={quiet()}>{w.resetDo}</button>
                    <button type="button" disabled={busy} onClick={() => setConfirm(null)} style={quiet()}>{w.cancel}</button>
                  </div>
                </div>
              ) : (
                <button type="button" disabled={busy} onClick={() => setConfirm('reset')} style={{ ...quiet(), alignSelf: 'flex-start' }}>{w.resetAll}</button>
              )}
            </div>
          )}
        </>
      )}

      {error === 'save' && <p role="alert" data-testid="words-save-failed" style={{ margin: 0, fontSize: 13, color: C.error }}>{m.saveFailed}</p>}
      {error === 'reset' && <p role="alert" data-testid="words-reset-failed" style={{ margin: 0, fontSize: 13, color: C.error }}>{w.resetFailed}</p>}
    </section>
  );
}
