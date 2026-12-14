'use client';

// The redesign's Me, made short (docs/ME_DRAWER_DESIGN.md, owner 11 Dec 2026). In this order:
//
//   who I am       the name, the plan, and «I'm becoming…» (the existing Becoming card)
//   my skills      the first three, then «+N»; Manage opens the skills sheet (the menu opens the same one)
//   my journey     how many summaries and conversations are kept; opens the summaries sheet
//   the budget     stays here (D-M1)
//   All settings   opens the one Settings sheet (the menu's ⚙️ opens the same one)
//
// Privacy, «your words return», patterns and Life Pro moved to the side menu; settings, help, delete and
// log out to the Settings sheet. Nothing of theirs is read on this screen any more (§6).
//
// `version` holds the shell's counters, raised when the privacy sheet deletes something (§7): the counts
// are re-read after any deletion, «I'm becoming…» after the journey's. `skillsVersion` is raised when the skills sheet closes.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { C, goldA, identityA } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { useSkills } from '@/lib-client/life/useLife';
import { readJourney } from '@/lib-client/life/journey';
import { listConversations } from '@/lib-client/life/conversations';
import { meCopy } from '@/lib/life/me-copy';
import { CONVERSATIONS_READ_CAP, JOURNEY_READ_CAP } from '@/lib/life/deletion-count';
import { fill } from '@/lib/life/today-copy';
import { menuCopy } from '@/lib/life/menu-copy';
import { Becoming } from '../../components/Becoming';
import { SKILL_LEVEL_KEYS } from '../../components/Skills';
import { MeBudget } from './MeBudget';
import { localDigits } from '@/lib/life/digits';
import { pluralPhrase, type PluralForms } from '@/lib/life/plural';
import type { MenuIdentity } from '../menu/SideMenu';

type Counts = { state: 'loading' } | { state: 'failed' } | { state: 'ok'; s: number; sAtLeast: boolean; c: number; cAtLeast: boolean };

/** The shell's counters, raised by the privacy sheet's deletions (§7). */
export interface MeVersion { counts: number; becoming: number }

/** How many skills the short list shows before «+N» (§3). */
export const SKILLS_SHOWN = 3;
const card: CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 };
const h2: CSSProperties = { margin: 0, fontSize: 16, fontWeight: 800, color: C.text };
const quiet: CSSProperties = { minHeight: 44, borderRadius: 12, border: `1px solid ${C.border}`, background: 'transparent', color: C.text, fontSize: 14, cursor: 'pointer', padding: '0 14px' };

export function MeView({ me, version, skillsVersion, onOpenJourney, onOpenSkills, onOpenSettings }: {
  me: MenuIdentity;
  /** Raised by the shell after the privacy sheet deleted something (§7). */
  version: MeVersion;
  /** Raised by the shell when the skills sheet closes: the short list is read again. */
  skillsVersion: number;
  onOpenJourney: () => void;
  onOpenSkills: () => void;
  onOpenSettings: () => void;
}) {
  const { t, locale } = useTranslation();
  const m = meCopy(locale);
  const mc = menuCopy(locale);
  const s = t.life.settings;
  const { username, signedIn, isPro } = me;
  const { skills, loading: skillsLoading, error: skillsError, reload: reloadSkills } = useSkills();
  // The skills sheet keeps its own list; this one is read again when the sheet closes (not on first paint,
  // which useSkills already reads).
  const skillsSeen = useRef(skillsVersion);
  useEffect(() => {
    if (skillsSeen.current === skillsVersion) return;
    skillsSeen.current = skillsVersion;
    reloadSkills();
  }, [skillsVersion, reloadSkills]);
  // What is kept, read from the source — and read AGAIN whenever it may have changed (a keep switch
  // turned off in the privacy sheet). A read that fails is said, with a retry; it is never shown as 0. At a read cap
  // the count is «at least» (owner review of the redesign chain, 28 Nov 2026).
  // Only the NEWEST read may write: a read started before a deletion can answer after the read
  // started by it, and must not put the deleted counts back (owner review of 2e0f43f).
  const [counts, setCounts] = useState<Counts>({ state: 'loading' });
  const countsAsked = useRef(0);
  const loadCounts = useCallback(() => {
    const n = ++countsAsked.current;
    setCounts({ state: 'loading' });
    void Promise.all([readJourney(), listConversations()]).then(([j, l]) => {
      if (n !== countsAsked.current) return;
      if (!j || !l) { setCounts({ state: 'failed' }); return; }
      const s = j.keeping ? j.entries.length : 0;
      const c = l.keeping ? l.conversations.length : 0;
      setCounts({ state: 'ok', s, sAtLeast: s >= JOURNEY_READ_CAP, c, cAtLeast: c >= CONVERSATIONS_READ_CAP });
    });
  }, []);
  // Read on first paint and again after every deletion the privacy sheet reports (`version`). Each read
  // takes a new sequence number, so a read started before the deletion cannot overwrite the newer one.
  useEffect(() => { loadCounts(); }, [loadCounts, version.counts]);
  const countText = (n: number, atLeast: boolean) => (atLeast ? fill(m.atLeast, { n }, locale) : localDigits(locale, n));
  // Where the language has its plural forms, each count is a whole phrase (number + noun) and «at least»
  // wraps the phrase: «٥٠٠ ملخص على الأقل», «at least 500 summaries».
  const countPhrase = (n: number, atLeast: boolean, forms: PluralForms) => {
    const phrase = pluralPhrase(locale, n, forms);
    return atLeast ? fill(m.atLeast, { n: phrase }) : phrase;
  };
  const countsLine = (c: { s: number; sAtLeast: boolean; c: number; cAtLeast: boolean }) => (m.countForms
    ? fill(m.counts, { s: countPhrase(c.s, c.sAtLeast, m.countForms.s), c: countPhrase(c.c, c.cAtLeast, m.countForms.c) })
    : fill(m.counts, { s: countText(c.s, c.sAtLeast), c: countText(c.c, c.cAtLeast) }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Who I am */}
      <section data-testid="me-identity" style={{ ...card, background: identityA(0.06), borderColor: identityA(0.25) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div aria-hidden="true" style={{ width: 52, height: 52, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center',
            background: identityA(0.16), color: C.identityInk, fontSize: 22, fontWeight: 800 }}>
            {(username ?? '·').charAt(0).toUpperCase()}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: C.text }}>
              {username ? <bdi dir="ltr">@{username}</bdi> : signedIn ? s.member : me.loading ? '…' : s.notSignedIn}
            </div>
            <div style={{ fontSize: 13, color: C.subtext }}>{isPro ? s.planPro : s.planFree}{signedIn ? ` · ${s.connectedPi}` : ''}</div>
          </div>
        </div>
        {/* «I'm becoming…» is deleted with the journey: remounting the card makes it read the source again. */}
        <div data-reused="becoming"><Becoming key={version.becoming} /></div>
      </section>

      {/* My skills */}
      <section data-testid="me-skills" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h2 style={h2}>{t.life.skills.title}</h2>
          <button type="button" onClick={onOpenSkills} style={quiet}>{m.manage}</button>
        </div>
        <div style={{ ...card, padding: '2px 16px', gap: 0 }}>
          {skillsLoading && skills.length === 0 ? <div aria-busy="true" style={{ height: 52 }} />
            : skillsError ? (
              <div role="alert" data-testid="skills-failed" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 0' }}>
                <span style={{ fontSize: 14, color: C.text }}>{m.skillsFailed}</span>
                <button type="button" onClick={reloadSkills} style={quiet}>{m.retry}</button>
              </div>
            )
            : skills.length === 0 ? <p style={{ margin: '14px 0', fontSize: 14, color: C.subtext }}>{m.noSkills}</p>
            : skills.slice(0, SKILLS_SHOWN).map((k, i) => {
              const step = ['LEARNING', 'PRACTISING', 'PROFICIENT', 'EXPERT'].indexOf(k.level) + 1;
              return (
                <div key={k.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, borderTop: i ? `1px solid ${C.border}` : 'none' }}>
                  <span translate="no" style={{ flex: 1, minWidth: 0, fontSize: 15, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><bdi>{k.name}</bdi></span>
                  <span style={{ fontSize: 12.5, color: C.subtext }}>{t.life.skills.levels[SKILL_LEVEL_KEYS[k.level]]}</span>
                  <span aria-hidden="true" style={{ display: 'inline-flex', gap: 3 }}>
                    {[1, 2, 3, 4].map((n) => <i key={n} style={{ width: 8, height: 8, borderRadius: 2, background: n <= step ? C.gold : C.surface2 }} />)}
                  </span>
                </div>
              );
            })}
          {skills.length > SKILLS_SHOWN && !skillsError && (
            <button type="button" data-testid="me-skills-more" onClick={onOpenSkills}
              style={{ ...quiet, border: 'none', padding: 0, minHeight: 44, color: C.subtext, textAlign: 'start', borderTop: `1px solid ${C.border}`, borderRadius: 0 }}>
              {fill(mc.moreSkills, { n: localDigits(locale, skills.length - SKILLS_SHOWN) })}
            </button>
          )}
        </div>
      </section>

      {/* My journey */}
      <section data-testid="me-journey" style={{ ...card, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={h2}>{m.journey}</h2>
          {counts.state === 'failed' ? (
            <div role="alert" data-testid="journey-counts-failed" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <span style={{ fontSize: 13, color: C.text }}>{m.countsFailed}</span>
              <button type="button" onClick={loadCounts} style={quiet}>{m.retry}</button>
            </div>
          ) : (
            <div data-testid="journey-counts" aria-busy={counts.state === 'loading'} style={{ fontSize: 13, color: C.subtext, marginTop: 2 }}>
              {counts.state === 'ok' ? countsLine(counts) : '…'}
            </div>
          )}
        </div>
        <button type="button" onClick={onOpenJourney} style={{ ...quiet, borderColor: goldA(0.5), color: C.gold }}>{m.openJourney}</button>
      </section>

      <MeBudget />

      <button type="button" data-testid="me-all-settings" onClick={onOpenSettings}
        style={{ ...quiet, minHeight: 48, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <span aria-hidden="true">⚙️</span>{mc.allSettings}
      </button>
    </div>
  );
}
