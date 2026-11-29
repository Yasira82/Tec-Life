'use client';

// A folded section of the redesign: a native <details>, with a visible arrow that says it opens.
//
// Why (owner, Pi Browser on Android, 29 Nov 2026): «حسب التطبيق» read as a heading over an empty space. A
// <summary> styled `display: flex` loses the browser's own disclosure triangle, so nothing said it could be
// tapped. Every fold in the redesign now carries the same arrow as My goals' «Done ⌄»: ⌄ closed, ⌃ open —
// aria-hidden, since the native <details>/<summary> already tells assistive tech whether it is open.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { C } from '@/lib-client/palette';

export function Fold({ testId, label, labelStyle, children }: {
  testId: string; label: ReactNode; labelStyle?: CSSProperties; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details data-testid={testId} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary style={{
        minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', listStyle: 'none',
        color: C.text, fontSize: 13.5, ...labelStyle,
      }}>
        <span>{label}</span>
        <span data-testid={`arrow-${testId}`} aria-hidden="true" style={{ color: C.subtext, fontSize: 14, lineHeight: 1 }}>{open ? '⌃' : '⌄'}</span>
      </summary>
      {children}
    </details>
  );
}
