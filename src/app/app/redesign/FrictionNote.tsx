'use client';

// One friction point (C1), as Today and My goals show it (approved Mockup 2): the state in words, an optional
// way forward, and «How do we know this?» — which opens the rule, THE RECORD ITSELF (the step lines, the three
// answers, the value before the step — owner review of #144), when it is checked again, and a way to the source:
// the goal, or My journey. Only the person's own data, already read for this screen; nothing new is fetched.
// A goal rule's date is labelled «last change to the goal» — never as the date the friction began.
// Words only: no colour carries the meaning, nothing judges the person, no «not now».
import { useState, type CSSProperties } from 'react';
import { C } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import type { Friction } from '@/lib/life/friction';
import { frictionCopy } from '@/lib/life/friction-copy';
import { fill } from '@/lib/life/today-copy';
import { localDigits } from '@/lib/life/digits';

/** A calendar day (YYYY-MM-DD) in the screen's language and digits. */
const dayText = (locale: Parameters<typeof localDigits>[0], day: string) =>
  localDigits(locale, new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)));

/** The short state beside a goal (goal rules only); `progress_stopped` names the day of the last logged step. */
export function frictionBadge(friction: Friction, locale: Parameters<typeof localDigits>[0]): string | null {
  const k = frictionCopy(locale);
  const m = friction.method;
  if (m === 'progress_stopped') return friction.value.lastStepDay ? fill(k.badge.progress_stopped, { d: dayText(locale, friction.value.lastStepDay) }) : null;
  return m === 'no_steps' || m === 'steps_none_ticked' ? k.badge[m] : null;
}

const btn: CSSProperties = {
  minHeight: 44, borderRadius: 12, border: `1px solid ${C.border}`, background: 'transparent',
  color: C.text, fontSize: 14, cursor: 'pointer', padding: '0 16px', alignSelf: 'flex-start',
};

export function FrictionNote({ friction, action, onAction, onOpenSource, testId }: {
  friction: Friction; action?: string; onAction?: () => void;
  /** Opens where the record lives: the goal (goal rules) or My journey (step and measure rules). */
  onOpenSource?: () => void;
  testId: string;
}) {
  const { locale } = useTranslation();
  const k = frictionCopy(locale);
  const [open, setOpen] = useState(false);
  const m = friction.method;
  const v = friction.value;
  const n = v.stepCount !== null ? localDigits(locale, v.stepCount) : v.daysWithout !== null ? localDigits(locale, v.daysWithout) : '';
  const date = (day: string) => dayText(locale, day);
  const days = [...new Set(friction.source_records.map((r) => r.day))].sort();
  const d = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(days.map(date));
  const hint = k.hint[m];

  return (
    <div data-testid={testId} data-method={m} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p style={{ margin: 0, fontSize: 15, color: C.text, lineHeight: 1.6 }}>
        {v.measureLabel !== null
          ? <>{k.state[m].split('{l}')[0]}<bdi translate="no">{v.measureLabel}</bdi>{k.state[m].split('{l}')[1]}</>
          : fill(k.state[m], { n, d: v.lastStepDay ? date(v.lastStepDay) : '' })}
      </p>
      {hint && <p style={{ margin: 0, fontSize: 13.5, color: C.subtext, lineHeight: 1.6 }}>{hint}</p>}
      {action && onAction && <button type="button" onClick={onAction} style={btn}>{action}</button>}
      <button type="button" aria-expanded={open} data-testid={`${testId}-how`} onClick={() => setOpen((o) => !o)}
        style={{ ...btn, border: 'none', padding: 0, color: C.subtext, display: 'flex', gap: 8, alignItems: 'center' }}>
        <span>{k.how}</span><span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
      </button>
      {open && (
        <div data-testid={`${testId}-records`} style={{ fontSize: 13, color: C.subtext, lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <p style={{ margin: 0 }}>{fill(k.method[m], { n, d })}</p>
          <Source friction={friction} date={date} k={k} locale={locale} testId={`${testId}-source`} />
          <p style={{ margin: 0 }}>{k.review[m]}</p>
          {onOpenSource && (
            <button type="button" data-testid={`${testId}-open-source`} onClick={onOpenSource} style={btn}>
              {v.goalId ? k.src.openGoal : k.src.openJourney}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The record a point was read from, as it is — the person's own words in <bdi>, dates in the screen's digits. */
function Source({ friction, date, k, locale, testId }: {
  friction: Friction; date: (day: string) => string; k: ReturnType<typeof frictionCopy>; locale: Parameters<typeof localDigits>[0]; testId: string;
}) {
  const v = friction.value;
  const day = friction.source_records[0]!.day;
  const box: CSSProperties = { margin: 0, padding: '8px 10px', borderRadius: 10, background: C.surface2, color: C.text, listStyle: 'none' };
  if (friction.method === 'progress_stopped' && v.lastStepDay) {
    return <p data-testid={testId} style={box}>{fill(k.src.lastStep, { d: date(v.lastStepDay) })}</p>;
  }
  if (friction.method === 'no_steps' || friction.method === 'steps_none_ticked') {
    return (
      <div data-testid={testId} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {v.stepLines && v.stepLines.length > 0 && (
          <>
            <span>{k.src.stepsHead}</span>
            <ul style={box}>
              {v.stepLines.map((t, i) => <li key={i}><span aria-hidden="true">☐ </span><bdi translate="no">{t}</bdi></li>)}
            </ul>
          </>
        )}
        <span data-testid={`${testId}-last-change`}>{fill(k.src.lastChange, { d: date(day) })}</span>
      </div>
    );
  }
  if (friction.method === 'not_yet_3_in_a_row' && v.answers) {
    return (
      <ul data-testid={testId} style={box}>
        {v.answers.map((a) => <li key={a.day}>{fill(k.src.answer, { d: date(a.day) })}</li>)}
      </ul>
    );
  }
  if (friction.method === 'measure_without_followup' && v.measureLabel !== null && v.measureBefore !== null) {
    const [a, rest = ''] = k.src.measure.split('{l}');
    return (
      <p data-testid={testId} style={box}>
        {a}<bdi translate="no">{v.measureLabel}</bdi>{fill(rest, { v: localDigits(locale, v.measureBefore), d: date(day) })}
      </p>
    );
  }
  return null;
}
