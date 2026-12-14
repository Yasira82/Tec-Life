'use client';

// The redesign's shell (Phase 1 Foundation) — shown ONLY to people the server switch names
// (../layout.tsx, lib/server/design-flag.ts). Everyone else gets ../page.tsx, unchanged.
//
// Four tabs — Today, My goals, My mirror, Me — in the order the approved mockups settled on,
// with the navigation, the sign-in door and the session wiring. Each tab is its rebuilt
// screen (Phase 1: #130 Today, #131 My goals, #132 Me, #133 My mirror); inside them, parts of
// today's app are reused unchanged where they already did the job (marked data-reused).
// The server switch and the current design are as the Foundation (#129) left them.
//
// The data reads are the same BFF routes the current design uses: no new endpoint, no
// change to what any route sends or returns.
import { useEffect, useRef, useState } from 'react';
import { usePiAuth } from '@yasser172/tec-auth';
import { Icon, type IconName } from '@yasser172/tec-ui';
import { C, bgA, goldA } from '@/lib-client/palette';
import { SAFE_BOTTOM } from '@/lib/safe-bottom';
import { useSubscription } from '@/lib-client/life/useLife';
import { useMe } from '@/lib-client/hooks/useMe';
import { useTranslation } from '@/lib/i18n';
import { sessionCopy } from '@/lib/life/session-copy';
import { isProPlan } from '../components/shared';
import { SignInGate } from '../components/SignInGate';
import { TodayView } from './today/TodayView';
import { GoalsView } from './goals/GoalsView';
import { MeView, type MeVersion } from './me/MeView';
import { MirrorView } from './mirror/MirrorView';
import { ProblemSession, type Resume } from '../components/ProblemSession';
import { JourneyView } from '../components/JourneyView';
import { Skills } from '../components/Skills';
import { LifePro } from '../components/LifePro';
import { GoalPrefillReader } from '../components/GoalPrefillReader';
import { Sheet } from './Sheet';
import { HeaderMenuButton, SideMenu, type MenuSheet } from './menu/SideMenu';
import { SettingsSheet } from './me/SettingsSheet';
import { PrivacySheet } from './me/PrivacySheet';
import { type GoalPrefill, stepAsGoal } from '@/lib/life/prefill';
import { countSession, countRedesignSeenToday } from '@/lib-client/life/sessionCounter';
import { useDesignMarker } from '@/lib-client/observability/clientErrors';

export type NewTab = 'today' | 'goals' | 'mirror' | 'me';
export const NEW_TABS: readonly NewTab[] = ['today', 'goals', 'mirror', 'me'];
const ICONS: Record<NewTab, IconName> = { today: 'sparkles', goals: 'target', mirror: 'trending', me: 'user' };

export function NewApp() {
  // F2: a browser error reported while this shell is on the screen says «design: new».
  useDesignMarker('new');
  return (
    <main data-design="new" style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: 'var(--tec-font-ui)', paddingBottom: `calc(112px + ${SAFE_BOTTOM})` }}>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: 'calc(18px + env(safe-area-inset-top)) 18px 0', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <SignInGate>
          <RedesignSeenToday />
          <Shell />
        </SignInGate>
      </div>
    </main>
  );
}

/**
 * Everything behind the sign-in door: the header with ☰ (all four tabs), the tab's screen, the side menu,
 * the one sheet that may be open, and the tab bar (docs/ME_DRAWER_DESIGN.md).
 *
 * One layer at a time (§4): an item in the menu closes the menu, puts focus back on ☰, and only then opens
 * its sheet — so the sheet's own focus rule (Sheet.tsx) returns focus to ☰ when it closes.
 */
export function Shell() {
  const { t, locale } = useTranslation();
  const { user, isAuthenticated } = usePiAuth();
  const { plan, daysRemaining } = useSubscription();
  const me = useMe();
  const isPro = isProPlan(plan ?? (user as { subscriptionPlan?: string } | null)?.subscriptionPlan);
  const username = me.username ?? user?.piUsername ?? null;
  const identity = { username, isPro, loading: me.loading, signedIn: me.authenticated || isAuthenticated || isPro || !!username };
  const [tab, setTab] = useState<NewTab>('today');
  const [inSession, setInSession] = useState(false);
  const [resume, setResume] = useState<Resume | undefined>(undefined);
  const [sessionKey, setSessionKey] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sheet, setSheet] = useState<MenuSheet | null>(null);
  // §7: raised when the privacy sheet deletes something. Any deletion re-reads Me's counts; the journey's
  // also re-reads «I'm becoming…», which is deleted with it (as before the menu: a conversations deletion
  // leaves the sentence alone and does not read it again).
  const [meVersion, setMeVersion] = useState<MeVersion>({ counts: 0, becoming: 0 });
  const [skillsVersion, setSkillsVersion] = useState(0);
  // Before the menu, privacy could only change on Me, so going back to another tab always read it afresh.
  // Now the privacy sheet opens over any tab: when it closes, the tab under it is mounted again so it reads
  // what was kept, shared and turned on as it is now. Me is not remounted: it refreshes through meVersion.
  // A conversation in progress is not remounted either (its words would be lost): it reads its journey and
  // its full-conversation setting again through `privacyVersion`.
  const [afterPrivacy, setAfterPrivacy] = useState(0);
  const [prefill, setPrefill] = useState<GoalPrefill | null>(null);
  const [prefillN, setPrefillN] = useState(0);
  const menuButton = useRef<HTMLButtonElement>(null);

  const goTo = (next: NewTab) => { if (next !== 'goals') setPrefill(null); setTab(next); };
  const openSession = (r?: Resume) => {
    if (r) countSession('c_resumed');
    setResume(r); setSessionKey((k) => k + 1); setInSession(true); setTab('today');
  };
  const openMenu = () => { setSheet(null); setMenuOpen(true); };
  const closeMenu = () => { setMenuOpen(false); menuButton.current?.focus(); };
  const openFromMenu = (next: MenuSheet) => { closeMenu(); setSheet(next); };
  const closeSheet = () => {
    if (sheet === 'skills') setSkillsVersion((v) => v + 1);
    if (sheet === 'privacy') setAfterPrivacy((v) => v + 1);
    setSheet(null);
  };
  const makeGoal = (step: string) => {
    const p = stepAsGoal(step); if (!p) return;
    setSheet(null); setPrefill(p); setPrefillN((n) => n + 1); setTab('goals');
  };

  return (
    <>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <HeaderMenuButton open={menuOpen} onClick={openMenu} buttonRef={menuButton} />
        {!(tab === 'today' && !inSession) && (
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, color: C.text }}>{t.life.v2.tabs[tab]}</h1>
        )}
      </header>

      <GoalPrefillReader onPrefill={(p) => { setPrefill(p); setTab('goals'); }} />
      {inSession && (
        <div hidden={tab !== 'today'}>
          <ProblemSession key={sessionKey} resume={resume} menuInHeader onMenu={openMenu} privacyVersion={afterPrivacy}
            onClose={() => { setInSession(false); setResume(undefined); }} />
        </div>
      )}
      {tab === 'today' && !inSession && (
        <TodayView key={`today-${afterPrivacy}`} onTalk={() => openSession()} onContinue={openSession}
          onGoals={() => goTo('goals')} onJourney={() => setSheet('journey')} />
      )}
      {tab === 'goals' && (
        <GoalsView isPro={isPro} prefill={prefill} onPrefillUsed={() => setPrefill(null)} key={prefill ? `pf:${prefillN}:${prefill.title}` : `goals-${afterPrivacy}`} />
      )}
      {tab === 'mirror' && <MirrorView key={`mirror-${afterPrivacy}`} onTalk={() => openSession()} />}
      {tab === 'me' && (
        <MeView me={identity} version={meVersion} skillsVersion={skillsVersion}
          onOpenJourney={() => setSheet('journey')} onOpenSkills={() => setSheet('skills')} onOpenSettings={() => setSheet('settings')} />
      )}

      <SideMenu open={menuOpen} onClose={closeMenu} onNew={() => openSession()} onContinue={openSession}
        onOpen={openFromMenu} me={identity} />

      {sheet === 'journey' && (
        <Sheet title={sessionCopy(locale).jTitle} testId="journey-sheet" onClose={closeSheet}>
          <JourneyView embedded only="summaries" onMakeGoal={makeGoal} />
        </Sheet>
      )}
      {sheet === 'skills' && (
        <Sheet title={t.life.skills.title} testId="skills-sheet" onClose={closeSheet}>
          <div data-reused="skills"><Skills /></div>
        </Sheet>
      )}
      {sheet === 'privacy' && <PrivacySheet onClose={closeSheet} onDeleted={(cat) => setMeVersion((v) => ({
        counts: v.counts + 1, becoming: cat === 'JOURNEY' ? v.becoming + 1 : v.becoming,
      }))} />}
      {sheet === 'pro' && (
        <Sheet title="Life Pro" testId="pro-sheet" onClose={closeSheet}>
          <div data-reused="life-pro"><LifePro isPro={isPro} daysRemaining={daysRemaining ?? null} /></div>
        </Sheet>
      )}
      {sheet === 'settings' && <SettingsSheet signedIn={identity.signedIn} onClose={closeSheet} />}

      <NewNav active={tab} onSelect={goTo} />
    </>
  );
}

/**
 * F3: this browser got the redesign today — one count a UTC day at most (sessionCounter.ts). Rendered INSIDE
 * SignInGate, so only a person the app opened for is counted: a visitor at the door sends nothing (D-T1-1,
 * docs/T1_DOOR_DESIGN.md §4 — once the door is the redesign's, the door must not count).
 */
export function RedesignSeenToday() {
  useEffect(() => { countRedesignSeenToday(); }, []);
  return null;
}

/** Four tabs, each at least 44×44 (WCAG 2.5.8 and the platforms' own minimum). */
export function NewNav({ active, onSelect }: { active: NewTab; onSelect: (t: NewTab) => void }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t.life.brand} style={{
      position: 'fixed', zIndex: 200,
      left: 12, right: 12, bottom: `calc(12px + ${SAFE_BOTTOM})`,
      maxWidth: 560, margin: '0 auto',
      background: bgA(0.9), backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
      border: `1px solid ${C.border}`, borderRadius: 22,
      display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', padding: 4,
    }}>
      {NEW_TABS.map((key) => {
        const on = active === key;
        return (
          <button key={key} type="button" onClick={() => onSelect(key)} aria-current={on ? 'page' : undefined}
            style={{
              minHeight: 56, minWidth: 44, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
              background: on ? goldA(0.12) : 'none', border: 'none', borderRadius: 18, cursor: 'pointer',
            }}>
            <Icon name={ICONS[key]} size={20} color={on ? C.gold : C.faint} strokeWidth={on ? 2.2 : 1.9} />
            <span style={{ fontSize: 11.5, fontWeight: on ? 700 : 500, color: on ? C.gold : C.faint, whiteSpace: 'nowrap' }}>
              {t.life.v2.tabs[key]}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
