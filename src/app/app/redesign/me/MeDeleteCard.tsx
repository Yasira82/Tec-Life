'use client';

// «Delete my Life data» — moved out of the privacy section to the end of Me, just above «Log out», so the
// one step that cannot be undone sits at the end of the page and not between switches (owner review of the
// Me screen, 3 Dec 2026). Moved as it was: the same words, the same route (purgeLifeData), the same two
// taps, the second tap disarming itself after six seconds, the button off while it works and after it is
// done, the failure said, and the page reloaded after a deletion the server confirmed.
import { useEffect, useState, type CSSProperties } from 'react';
import { C, errorA } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { purgeLifeData } from '@/lib-client/life/useLife';

const card: CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16 };

export function MeDeleteCard() {
  const { t } = useTranslation();
  const p = t.life.privacy;
  const [purgeArmed, setPurgeArmed] = useState(false);
  const [purge, setPurge] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');

  // The second tap of «delete my data» disarms itself, as on the current screen.
  useEffect(() => {
    if (!purgeArmed) return;
    const id = setTimeout(() => setPurgeArmed(false), 6000);
    return () => clearTimeout(id);
  }, [purgeArmed]);

  const removeAll = async () => {
    if (!purgeArmed) { setPurgeArmed(true); return; }
    setPurgeArmed(false); setPurge('busy');
    try { await purgeLifeData(); setPurge('done'); setTimeout(() => window.location.reload(), 900); }
    catch { setPurge('failed'); }
  };

  return (
    <section data-testid="me-delete" style={card}>
      <div style={{ fontSize: 15, fontWeight: 700, color: C.error }}>{p.deleteTitle}</div>
      <p style={{ fontSize: 12.5, color: C.subtext, margin: '6px 0 12px', lineHeight: 1.6 }}>{p.deleteDesc}</p>
      <button type="button" onClick={() => void removeAll()} disabled={purge === 'busy' || purge === 'done'} style={{
        width: '100%', minHeight: 48, borderRadius: 12, cursor: 'pointer', fontSize: 14, fontWeight: 800, color: C.error,
        background: purgeArmed ? errorA(0.16) : errorA(0.06), border: `1px solid ${errorA(purgeArmed ? 0.55 : 0.28)}`,
      }}>
        {purge === 'busy' ? p.deleting : purge === 'done' ? p.deleted : purgeArmed ? p.confirm : p.delete}
      </button>
      {purge === 'failed' && <p role="alert" style={{ fontSize: 12.5, color: C.error, margin: '10px 0 0' }}>{p.failed}</p>}
    </section>
  );
}
