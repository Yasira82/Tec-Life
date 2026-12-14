'use client';

// C2 · Life Patterns — the switch in Me, beside «your words return» (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §3.2, §7).
// Optional and off until turned on; it says that Life works the same without it.
//
//   Its state      GET /patterns/settings (`granted`) — never the days read. Written through PUT /consent
//                  { DISCOVERIES }, audited there. Turning it off deletes nothing (nothing is stored), so it asks nothing.
//   The journey    read from GET /consent (JOURNEY); while it is off, one line says Patterns need it.
// Every state shown is the server's: after a write the section reads again. A read that fails says so with a
// retry; it never draws a switch it could not read.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { C } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { meCopy } from '@/lib/life/me-copy';
import { fill } from '@/lib/life/today-copy';
import { patternsCopy } from '@/lib/life/patterns-copy';
import { readPatternsSettings, setDiscoveries } from '@/lib-client/life/patterns';
import { Switch } from './MePrivacy';

type State = { phase: 'loading' } | { phase: 'failed' } | { phase: 'ok'; granted: boolean; journey: boolean };

const card: CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 };
const note: CSSProperties = { margin: 0, fontSize: 12.5, color: C.subtext, lineHeight: 1.55 };

/** JOURNEY's grant from GET /consent; null = could not be read. */
async function readJourneyGranted(): Promise<boolean | null> {
  try {
    const res = await fetch('/api/bff/life/consent', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return null;
    const list = ((await res.json()) as { data?: { consent?: { category?: unknown; granted?: unknown }[] } })?.data?.consent;
    if (!Array.isArray(list)) return null;
    const row = list.find((c) => c?.category === 'JOURNEY');
    return row && typeof row.granted === 'boolean' ? row.granted : null;
  } catch { return null; }
}

export function MePatterns() {
  const { locale } = useTranslation();
  const k = patternsCopy(locale);
  const m = meCopy(locale);
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const asked = useRef(0);
  const load = useCallback(async () => {
    const n = ++asked.current;
    const [settings, journey] = await Promise.all([readPatternsSettings(), readJourneyGranted()]);
    if (n !== asked.current) return;
    setState(settings && journey !== null ? { phase: 'ok', granted: settings.granted, journey } : { phase: 'failed' });
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (state.phase === 'loading') return <div aria-busy="true" data-testid="me-patterns" style={{ ...card, height: 110, opacity: 0.6 }} />;
  if (state.phase === 'failed') {
    return (
      <section data-testid="me-patterns" role="alert" style={card}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.text }}>{k.meTitle}</h2>
        <p style={{ margin: 0, fontSize: 14, color: C.text }}>{m.loadFailed}</p>
        <button type="button" onClick={() => { setState({ phase: 'loading' }); void load(); }}
          style={{ minHeight: 44, padding: '0 14px', borderRadius: 12, fontSize: 14, cursor: 'pointer', background: 'transparent', border: `1px solid ${C.border}`, color: C.text, alignSelf: 'flex-start' }}>{m.retry}</button>
      </section>
    );
  }

  const change = async (on: boolean) => {
    setBusy(true); setFailed(false);
    const ok = await setDiscoveries(on);
    setBusy(false);
    if (!ok) setFailed(true);
    await load();                                           // the server's truth, either way
  };

  return (
    <section data-testid="me-patterns" aria-labelledby="me-patterns-h" style={card}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 id="me-patterns-h" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.text }}>{k.meTitle}</h2>
          <p style={{ ...note, marginTop: 4 }}>{k.meDesc}</p>
        </div>
        <Switch on={state.granted} disabled={busy} label={k.meTitle} onChange={(v) => void change(v)} />
      </div>
      {!state.journey && <p data-testid="patterns-needs-journey" style={{ ...note, color: C.gold }}>{fill(k.needsJourney, { k: m.keepJourney })}</p>}
      {failed && <p role="alert" data-testid="patterns-save-failed" style={{ margin: 0, fontSize: 13, color: C.error }}>{m.saveFailed}</p>}
    </section>
  );
}
