'use client';

// The redesign's side menu, laid out like a chat app's (docs/ME_DRAWER_DESIGN.md §4, owner 11 Dec 2026):
//
//   ＋ New conversation                      the one primary action
//   My journey · My skills · Privacy · Pro   each opens its sheet — the menu closes FIRST, so one layer shows
//   Conversations                            the kept conversations, read when the menu opens
//   (y) @name · plan                  ⚙️     stays on screen; ⚙️ opens the one Settings sheet
//
// A panel from the reading side (`inset-inline-start`): the right in Arabic, the left in English. The menu
// reads nothing of its own but the conversations; the identity row shows what the shell already holds.
// The old design keeps its own drawer (../../components/JourneyDrawer.tsx), untouched.
import { useEffect, useRef, type CSSProperties } from 'react';
import { C, bgA, goldA, identityA } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { SAFE_BOTTOM } from '@/lib/safe-bottom';
import { sessionCopy } from '@/lib/life/session-copy';
import { meCopy } from '@/lib/life/me-copy';
import { menuCopy } from '@/lib/life/menu-copy';
import { JourneyView } from '../../components/JourneyView';
import type { Resume } from '../../components/ProblemSession';
import { trapTab } from '../Sheet';

export type MenuSheet = 'journey' | 'skills' | 'privacy' | 'pro' | 'settings';

export interface MenuIdentity { username: string | null; signedIn: boolean; loading: boolean; isPro: boolean }

const row: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 48, padding: '0 10px',
  background: 'transparent', border: 'none', borderRadius: 12, color: 'inherit', fontSize: 15, cursor: 'pointer', textAlign: 'start',
};

/** The ☰ in the header of all four tabs: 44×44, with the menu's open state (§8). */
export function HeaderMenuButton({ open, onClick, buttonRef }: {
  open: boolean; onClick: () => void; buttonRef: React.Ref<HTMLButtonElement>;
}) {
  const { locale } = useTranslation();
  const n = menuCopy(locale).menu;
  return (
    <button ref={buttonRef} type="button" data-testid="menu-button" onClick={onClick}
      aria-label={n} title={n} aria-haspopup="dialog" aria-expanded={open}
      style={{ width: 44, height: 44, flex: 'none', borderRadius: 12, border: `1px solid ${C.border}`,
        background: 'transparent', color: C.text, fontSize: 20, cursor: 'pointer' }}>
      ☰
    </button>
  );
}

export function SideMenu({ open, onClose, onNew, onContinue, onOpen, me }: {
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  onContinue: (r: Resume) => void;
  /** Opens a sheet. The shell closes the menu first, then opens it (§4). */
  onOpen: (sheet: MenuSheet) => void;
  me: MenuIdentity;
}) {
  const { t, locale, dir } = useTranslation();
  const s = sessionCopy(locale);
  const m = meCopy(locale);
  const mc = menuCopy(locale);
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { closeRef.current(); return; }
      if (panel.current) trapTab(e, panel.current);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const items: { key: MenuSheet; icon: string; label: string }[] = [
    { key: 'journey', icon: '🧭', label: s.jTitle },
    { key: 'skills', icon: '🎯', label: t.life.skills.title },
    { key: 'privacy', icon: '🔒', label: mc.privacy },
    { key: 'pro', icon: '⭐', label: 'Life Pro' },
  ];
  const chevron = <span aria-hidden="true" style={{ color: C.faint, display: 'inline-block', transform: dir === 'rtl' ? 'scaleX(-1)' : undefined }}>›</span>;
  const st = t.life.settings;

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300 }}>
      <div data-testid="side-menu-scrim" onClick={onClose} aria-hidden="true" style={{ position: 'absolute', inset: 0, background: bgA(0.7) }} />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={mc.menu} tabIndex={-1} data-testid="side-menu"
        style={{ position: 'absolute', top: 0, bottom: 0, insetInlineStart: 0, width: 'min(86vw, 380px)', boxSizing: 'border-box',
          background: C.bg, borderInlineEnd: `1px solid ${C.border}`, color: C.text, outline: 'none',
          display: 'flex', flexDirection: 'column', padding: 'calc(12px + env(safe-area-inset-top)) 12px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
          <div style={{ fontSize: 17, fontWeight: 800, paddingInlineStart: 6 }}>{mc.menu}</div>
          <button type="button" onClick={onClose} aria-label={s.closeMenu}
            style={{ width: 44, height: 44, background: 'transparent', border: 'none', color: C.subtext, fontSize: 20, cursor: 'pointer' }}>✕</button>
        </div>
        <button type="button" data-testid="menu-new" onClick={() => { onNew(); onClose(); }}
          style={{ minHeight: 48, borderRadius: 14, border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 800,
            background: `linear-gradient(135deg, ${C.gold}, ${C.goldDark})`, color: C.onGold }}>
          ＋ {s.newConversation}
        </button>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', margin: '10px -4px 0', padding: '0 4px 12px' }}>
          <nav aria-label={mc.menu}>
            {items.map((it) => (
              <button key={it.key} type="button" data-testid={`menu-item-${it.key}`} style={row} onClick={() => onOpen(it.key)}>
                <span aria-hidden="true" style={{ width: 22, textAlign: 'center' }}>{it.icon}</span>
                <span style={{ flex: 1, minWidth: 0 }}>{it.label}</span>
                {chevron}
              </button>
            ))}
          </nav>
          <div data-testid="menu-conversations" style={{ borderTop: `1px solid ${C.border}`, marginTop: 8, paddingTop: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: C.subtext, padding: '0 6px 4px' }}>{mc.conversations}</div>
            <div style={{ padding: '0 6px' }}>
              <JourneyView embedded only="conversations" onContinue={(r) => { onContinue(r); onClose(); }} />
            </div>
          </div>
        </div>

        <div data-testid="menu-identity" style={{ display: 'flex', alignItems: 'center', gap: 10, borderTop: `1px solid ${C.border}`,
          padding: `10px 6px calc(10px + ${SAFE_BOTTOM})` }}>
          <div aria-hidden="true" style={{ width: 36, height: 36, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center',
            background: identityA(0.16), color: C.identityInk, fontSize: 16, fontWeight: 800 }}>
            {(me.username ?? '·').charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {me.username ? <bdi dir="ltr">@{me.username}</bdi> : me.signedIn ? st.member : me.loading ? '…' : st.notSignedIn}
            </div>
            <div style={{ fontSize: 12, color: C.subtext }}>{me.isPro ? st.planPro : st.planFree}</div>
          </div>
          <button type="button" data-testid="menu-settings" onClick={() => onOpen('settings')} aria-label={m.settings} title={m.settings}
            style={{ width: 44, height: 44, flex: 'none', borderRadius: 12, border: `1px solid ${goldA(0.35)}`, background: 'transparent', fontSize: 18, cursor: 'pointer', color: C.text }}>
            ⚙️
          </button>
        </div>
      </div>
    </div>
  );
}
