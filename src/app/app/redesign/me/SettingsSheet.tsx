'use client';

// The one Settings destination (docs/ME_DRAWER_DESIGN.md §5): opened from the side menu's ⚙️ AND from Me's
// «All settings» — one component, so the two ways in cannot drift apart. In this order:
//   1. theme, language, primary focus — the same controls and stores as before;
//   2. the admin readings, folded — drawn only when the service lets one show;
//   3. help, links, about, invite — folded;
//   4. «Delete my Life data»;
//   5. «Log out», last.
// Preferences are read when the sheet opens, not before.
import { useEffect, useState, type CSSProperties } from 'react';
import { usePiAuth } from '@yasser172/tec-auth';
import { C } from '@/lib-client/palette';
import { THEME_ORDER, readTheme, saveTheme, type ThemeChoice } from '@/lib-client/theme';
import { useTranslation } from '@/lib/i18n';
import { LOCALES } from '@/lib/i18n/locales';
import { usePreferences } from '@/lib-client/life/useLife';
import { meCopy } from '@/lib/life/me-copy';
import { uiCopy } from '@/lib/life/ui-copy';
import { InviteCard } from '@/components/referral/InviteCard';
import { FeedbackCard } from '@/components/feedback/FeedbackCard';
import { SocialLinks } from '@/components/social/SocialLinks';
import { Sheet } from '../Sheet';
import { Fold } from '../Fold';
import { MeDeleteCard } from './MeDeleteCard';
import { AdminReadings } from './AdminReadings';

const FOCUS_OPTIONS = ['Saving', 'Earning', 'Learning', 'Building', 'Trading'];
const card: CSSProperties = { background: C.bg, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 };
const quiet: CSSProperties = { minHeight: 44, borderRadius: 12, border: `1px solid ${C.border}`, background: 'transparent', color: C.text, fontSize: 14, cursor: 'pointer', padding: '0 14px' };
const field: CSSProperties = { minHeight: 44, fontSize: 16, background: C.bg, color: C.text, border: `1px solid ${C.border}`, borderRadius: 12, padding: '0 10px', maxWidth: 200 };

export function SettingsSheet({ signedIn, onClose }: { signedIn: boolean; onClose: () => void }) {
  const { t, locale, setLocale } = useTranslation();
  const m = meCopy(locale);
  const s = t.life.settings;
  const { logout } = usePiAuth();
  const { prefs, loading: prefsLoading, saving, save } = usePreferences();
  const [theme, setTheme] = useState<ThemeChoice>('system');
  useEffect(() => { setTheme(readTheme()); }, []);

  return (
    <Sheet title={m.settings} testId="settings-sheet" onClose={onClose}>
      <section data-testid="me-settings" style={card}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 15, color: C.text }}>{s.theme}</span>
          <div role="group" aria-label={s.theme} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {THEME_ORDER.map((v) => (
              <button key={v} type="button" aria-pressed={theme === v} onClick={() => { setTheme(v); saveTheme(v); }}
                style={{ ...quiet, borderColor: theme === v ? C.gold : C.border, color: theme === v ? C.text : C.subtext }}>
                {v === 'system' ? s.themeSystem : v === 'light' ? s.themeLight : s.themeDark}
              </button>
            ))}
          </div>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontSize: 15, color: C.text }}>{t.life.prefs.language}</span>
          <select value={locale} style={field}
            onChange={(e) => { const v = e.target.value as typeof locale; setLocale(v); void save({ language: v }); }}>
            {LOCALES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.native}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontSize: 15, color: C.text }}>{t.life.prefs.primaryFocus}</span>
          <select value={prefs.focus ?? ''} disabled={prefsLoading || saving} style={field} onChange={(e) => void save({ focus: e.target.value })}>
            <option value="">—</option>
            {FOCUS_OPTIONS.map((f) => <option key={f} value={f}>{uiCopy(locale).focus[f as keyof ReturnType<typeof uiCopy>['focus']] ?? f}</option>)}
          </select>
        </label>
      </section>

      {/* Admin-only readings, folded: the section draws nothing until the service lets one of them show. */}
      <AdminReadings />

      {/* Help, links, about, invite — folded, as reference material */}
      <Fold testId="me-more" label={m.more} labelStyle={{ fontSize: 15, fontWeight: 700 }}>
        <div data-reused="more" style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8 }}>
          <div style={card}>
            <div style={{ fontSize: 13, color: C.subtext }}>{t.life.feedback.hint}</div>
            <FeedbackCard page="/app/me" />
          </div>
          <div style={card}><SocialLinks /></div>
          <div style={{ ...card, gap: 6, fontSize: 14, color: C.subtext }}>
            <div>{s.version}: 1.0.0</div><div>{s.domain}: life.pi</div><div>{s.builtOn}: {s.builtOnPi}</div>
          </div>
          <InviteCard />
        </div>
      </Fold>

      {/* The one step that cannot be undone: last, just above «Log out». */}
      <MeDeleteCard />

      {signedIn && (
        <button type="button" onClick={() => { void logout(); }} style={{ ...quiet, minHeight: 48, color: C.error, borderColor: C.error, fontWeight: 800 }}>{s.logout}</button>
      )}
    </Sheet>
  );
}
