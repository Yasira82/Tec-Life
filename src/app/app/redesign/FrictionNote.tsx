'use client';

// One friction point (C1), as Today and My goals show it (approved Mockup 2): the state in words, an optional
// way forward, and «How do we know this?» — which opens the rule and the records it was read from, and when it
// is checked again. Words only: no colour carries the meaning, nothing judges the person, no «not now».
import { useState, type CSSProperties } from 'react';
import { C } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import type { Friction } from '@/lib/life/friction';
import { frictionCopy } from '@/lib/life/friction-copy';
import { fill } from '@/lib/life/today-copy';
import { localDigits } from '@/lib/life/digits';

const btn: CSSProperties = {
  minHeight: 44, borderRadius: 12, border: `1px solid ${C.border}`, background: 'transparent',
  color: C.text, fontSize: 14, cursor: 'pointer', padding: '0 16px', alignSelf: 'flex-start',
};

export function FrictionNote({ friction, action, onAction, testId }: {
  friction: Friction; action?: string; onAction?: () => void; testId: string;
}) {
  const { locale } = useTranslation();
  const k = frictionCopy(locale);
  const [open, setOpen] = useState(false);
  const m = friction.method;
  const v = friction.value;
  const n = v.stepCount !== null ? localDigits(locale, v.stepCount) : '';
  const date = (day: string) => localDigits(locale, new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)));
  const days = [...new Set(friction.source_records.map((r) => r.day))].sort();
  const d = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(days.map(date));
  const hint = k.hint[m];

  return (
    <div data-testid={testId} data-method={m} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p style={{ margin: 0, fontSize: 15, color: C.text, lineHeight: 1.6 }}>
        {v.measureLabel !== null
          ? <>{k.state[m].split('{l}')[0]}<bdi translate="no">{v.measureLabel}</bdi>{k.state[m].split('{l}')[1]}</>
          : fill(k.state[m], { n })}
      </p>
      {hint && <p style={{ margin: 0, fontSize: 13.5, color: C.subtext, lineHeight: 1.6 }}>{hint}</p>}
      {action && onAction && <button type="button" onClick={onAction} style={btn}>{action}</button>}
      <button type="button" aria-expanded={open} data-testid={`${testId}-how`} onClick={() => setOpen((o) => !o)}
        style={{ ...btn, border: 'none', padding: 0, color: C.subtext, display: 'flex', gap: 8, alignItems: 'center' }}>
        <span>{k.how}</span><span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
      </button>
      {open && (
        <div data-testid={`${testId}-records`} style={{ fontSize: 13, color: C.subtext, lineHeight: 1.6 }}>
          <p style={{ margin: 0 }}>{fill(k.method[m], { n, d })}</p>
          <p style={{ margin: '4px 0 0' }}>{k.review[m]}</p>
        </div>
      )}
    </div>
  );
}
