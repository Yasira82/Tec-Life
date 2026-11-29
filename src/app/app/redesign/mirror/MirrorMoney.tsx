'use client';

// The redesign's cash flow, in «My mirror», under «Month» only (A2 — owner, 2026-11-28; KB plan §4 A2).
// The same route and data the current design uses — nothing new on the server:
//   in   ← seller payouts SENT to this person   (commerce-service, via /api/bff/life/cashflow)
//   out  ← completed payments                   (payment-service, via the same route)
// Presented, never copied into Life.
//
// What it shows is read STRICTLY (src/lib/life/cashflow-view.ts):
//   • each side is either complete, or said to be partial / unreadable — never a 0, never a smaller number.
//     Unreadable offers a retry; partial is a fixed limit, so it is explained, with no retry that cannot help;
//   • a retry clears the earlier reading at once: old figures never stand in for the new read;
//   • one item of the wrong shape, or a total its lines do not add up to, makes the whole answer unread —
//     said, with a retry — and the rest of the mirror works as usual;
//   • the net only when BOTH sides are complete, computed here from the exact totals, and said in words
//     («out is more than in by 3π») — never by a colour or a minus sign alone;
//   • the month is the CALENDAR month (that is what the route counts), and the card says so: the mirror's
//     «Month» is the last 30 days, and the two must not be read as one number.
// Not counted: campaign rewards (the claim carries no amount) — said on the card.
import type { CSSProperties } from 'react';
import { C } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { useCashflow } from '@/lib-client/life/useLife';
import { appLabel } from '../../components/Money';
import { cashflowCopy } from '@/lib/life/cashflow-copy';
import { mirrorCopy } from '@/lib/life/mirror-copy';
import { fill } from '@/lib/life/today-copy';
import { localDigits } from '@/lib/life/digits';
import { currentPeriod } from '@/lib/life/money';
import { readCashflowView, type CashflowViewSide, type SideStatus } from '@/lib/life/cashflow-view';

const card: CSSProperties = {
  background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: 16,
  display: 'flex', flexDirection: 'column', gap: 12,
};
const muted: CSSProperties = { margin: 0, color: C.subtext, fontSize: 12.5, lineHeight: 1.6 };
const btn: CSSProperties = {
  minHeight: 44, borderRadius: 12, border: `1px solid ${C.border}`, background: 'transparent',
  color: C.text, fontSize: 14, cursor: 'pointer', alignSelf: 'flex-start', padding: '0 16px',
};

export function MirrorMoney() {
  const { t, locale } = useTranslation();
  const k = cashflowCopy(locale);
  const m = mirrorCopy(locale);
  const other = t.life.budget.other;
  const { cashflow: raw, loading, reload } = useCashflow();
  const view = raw ? readCashflowView(raw) : null;
  const pi = (v: string) => localDigits(locale, v);

  const monthOf = (period: string) =>
    new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(`${period}-01T00:00:00Z`));
  const heading = fill(k.heading, { month: monthOf(view?.period ?? currentPeriod()) });

  let body;
  if (loading) {
    body = <div aria-busy="true" style={{ height: 150, borderRadius: 18, background: C.surface, border: `1px solid ${C.border}`, opacity: 0.6 }} />;
  } else if (!view) {
    body = (
      <div role="alert" data-testid="money-failed" style={card}>
        <p style={{ margin: 0, color: C.text, fontSize: 14 }}>{m.failed}</p>
        <button type="button" onClick={reload} style={btn}>{m.retry}</button>
      </div>
    );
  } else {
    // Retry only where reading again can help. «unknown» = the service did not answer as expected, so a new
    // read may succeed. «partial» = the month holds more rows than one read returns (over 100 payments, or the
    // 200-payout cap) — a fixed limit that a retry cannot pass, so it is explained instead (owner review of #140).
    const unread = view.inStatus === 'unknown' || view.outStatus === 'unknown';
    const partial = view.inStatus === 'partial' || view.outStatus === 'partial';
    const net = view.net;
    body = (
      <div style={card}>
        <p style={muted}>{k.calendar}</p>
        <Side id="money-in" label={k.inLabel} hint={k.inHint} side={view.in} status={view.inStatus} k={k} pi={pi} />
        <Side id="money-out" label={k.outLabel} hint={k.outHint} side={view.out} status={view.outStatus} k={k} pi={pi} />
        <div data-testid="money-net" style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12, fontSize: 15, fontWeight: 700, color: net ? C.text : C.subtext }}>
          {!net ? <span style={{ fontWeight: 400, fontSize: 13.5 }}>{k.noNet}</span>
            : net.sign === 'even' ? k.even
            : fill(net.sign === 'more_in' ? k.moreIn : k.moreOut, { n: pi(net.amount) })}
        </div>
        {partial && <p data-testid="money-partial-why" style={muted}>{k.partialWhy}</p>}
        {unread && <button type="button" data-testid="money-retry" onClick={reload} style={btn}>{m.retry}</button>}
        {(view.in?.byApp.length || view.out?.byApp.length) ? (
          <details data-testid="money-by-app">
            <summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', color: C.text, fontSize: 13.5 }}>{k.byApp}</summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {view.in && view.in.byApp.length > 0 && <Apps title={k.inLabel} side={view.in} id="money-in-apps" other={other} pi={pi} />}
              {view.out && view.out.byApp.length > 0 && <Apps title={k.outLabel} side={view.out} id="money-out-apps" other={other} pi={pi} />}
            </div>
          </details>
        ) : null}
        <p style={muted}>{k.rewards}</p>
        <p style={muted}>{k.source}</p>
      </div>
    );
  }

  return (
    <section data-testid="mirror-money" aria-labelledby="mirror-money-h">
      <h2 id="mirror-money-h" style={{ fontSize: 17, fontWeight: 800, margin: '0 0 8px', color: C.text }}>{heading}</h2>
      {body}
    </section>
  );
}

function Side({ id, label, hint, side, status, k, pi }: {
  id: string; label: string; hint: string; side: CashflowViewSide | null; status: SideStatus | null;
  k: ReturnType<typeof cashflowCopy>; pi: (v: string) => string;
}) {
  return (
    <div data-testid={id} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{label}</div>
        <div style={{ fontSize: 12, color: C.subtext, lineHeight: 1.5 }}>{hint}</div>
      </div>
      <div data-testid={`${id}-value`} style={{ fontSize: side ? 18 : 13, fontWeight: side ? 800 : 400, color: side ? C.text : C.subtext, textAlign: 'end' }}>
        {side ? <bdi>{pi(side.total)}π</bdi> : status === 'partial' ? k.partial : k.unknown}
      </div>
    </div>
  );
}

function Apps({ title, side, id, other, pi }: { title: string; side: CashflowViewSide; id: string; other: string; pi: (v: string) => string }) {
  return (
    <div data-testid={id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 13, color: C.subtext }}>
      <span>{title}:</span>
      {side.byApp.map((a) => (
        <bdi key={a.app} data-testid={`${id}-${a.app}`} style={{ border: `1px solid ${C.border}`, borderRadius: 999, padding: '2px 10px', whiteSpace: 'nowrap' }}>
          <bdi>{appLabel(a.app, other)}</bdi> <bdi>{pi(a.amount)}π</bdi>
        </bdi>
      ))}
    </div>
  );
}
