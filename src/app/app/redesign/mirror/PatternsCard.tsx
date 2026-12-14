'use client';

// C2 · Life Patterns in «My mirror» (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §5, §6, §9). One card at most; no
// notification; nothing on Today. Every state is decided from the read just made — nothing is kept between visits.
//
//   off · journey off · unknown   → NOTHING here (off and journey off are explained by the switch in Me; an unread
//                                   or partly read journey is never «not enough» and never a result)
//   not enough                    → one quiet line, with NO count and no progress toward a threshold (§5.1)
//   preliminary                   → the two counts as counts, «first observation», the caution; «How do we know
//                                   this?» opens the rule, the period, every counted day with its group and answer,
//                                   the summary days they follow, the days left out, and when it is checked again.
import { useEffect, useState, type CSSProperties } from 'react';
import { C, goldA } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n/locales';
import { fill } from '@/lib/life/today-copy';
import { localDigits } from '@/lib/life/digits';
import { canShow } from '@/lib/life/observation';
import { patternState, type PatternState } from '@/lib/life/patterns';
import { patternsCopy } from '@/lib/life/patterns-copy';
import { shiftDay } from '@/lib/life/step-week';
import { readPatternDays } from '@/lib-client/life/patterns';
import { Fold } from '../Fold';

const card: CSSProperties = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 };
const line: CSSProperties = { margin: 0, fontSize: 14.5, color: C.text, lineHeight: 1.6 };
const small: CSSProperties = { margin: 0, fontSize: 13, color: C.subtext, lineHeight: 1.6 };

const dayText = (locale: Locale, day: string) =>
  localDigits(locale, new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)));

export function PatternsCard() {
  const { locale } = useTranslation();
  const k = patternsCopy(locale);
  const [state, setState] = useState<PatternState | null>(null);

  useEffect(() => {
    let live = true;
    void readPatternDays().then((r) => {
      if (!live) return;
      if (r.kind === 'ok') setState(patternState(r.data, new Date()));
      else setState({ state: r.kind });
    });
    return () => { live = false; };
  }, []);

  if (!state || state.state === 'off' || state.state === 'journey_off' || state.state === 'unknown') return null;

  const n = (v: number) => localDigits(locale, v);
  if (state.state === 'not_enough') {
    return (
      <section data-testid="mirror-patterns" data-state="not_enough" aria-labelledby="mirror-patterns-h" style={card}>
        <h2 id="mirror-patterns-h" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.text }}>{k.title}</h2>
        <p data-testid="patterns-not-enough" style={small}>{k.notEnough}</p>
      </section>
    );
  }

  const o = state.observation;
  if (!canShow(o, new Date())) return null;
  const v = o.value;
  const answer = (a: keyof typeof k.answer) => k.answer[a];
  return (
    <section data-testid="mirror-patterns" data-state="preliminary" aria-labelledby="mirror-patterns-h" style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h2 id="mirror-patterns-h" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.text }}>{k.title}</h2>
        <span data-testid="patterns-preliminary" style={{ fontSize: 12, fontWeight: 700, color: C.gold, border: `1px solid ${goldA(0.5)}`, borderRadius: 999, padding: '2px 10px' }}>{k.preliminary}</span>
      </div>
      <p data-testid="patterns-after" style={line}>{fill(k.after, { n: n(v.after.days), d: n(v.after.done) })}</p>
      <p data-testid="patterns-other" style={line}>{fill(k.other, { n: n(v.other.days), d: n(v.other.done) })}</p>
      <p data-testid="patterns-caution" style={small}>{k.caution}</p>
      <Fold testId="patterns-how" label={k.how}>
        <div data-testid="patterns-records" style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
          <p style={small}>{k.rule}</p>
          <p style={small}>{fill(k.period, { a: dayText(locale, o.period.from), b: dayText(locale, o.period.to) })}</p>
          {(['after', 'other'] as const).map((g) => (
            <div key={g}>
              <p style={{ ...small, fontWeight: 700, color: C.text }}>{g === 'after' ? k.afterHead : k.otherHead}</p>
              <ul data-testid={`patterns-days-${g}`} style={{ margin: 0, paddingInlineStart: 18, fontSize: 13, color: C.subtext, lineHeight: 1.7 }}>
                {v.days.filter((d) => d.group === g).map((d) => (
                  <li key={d.day}>
                    {dayText(locale, d.day)} — {answer(d.answer)}
                    {g === 'after' && <> · {fill(k.keptOn, { d: dayText(locale, shiftDay(d.day, -1)) })}</>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {v.leftOut > 0 && <p data-testid="patterns-left-out" style={small}>{fill(k.leftOut, { n: n(v.leftOut) })}</p>}
          <p style={small}>{k.review}</p>
        </div>
      </Fold>
    </section>
  );
}
