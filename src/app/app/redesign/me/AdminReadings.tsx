'use client';

// The owner's three readings, in one section folded by default (owner review of the Me screen, 3 Dec 2026).
//
// Who sees it is decided by the SERVICE, as before: each reading asks its own admin route, and the service
// answers 403 to anyone who is not an admin — the reading then draws nothing. The screen holds no admin flag.
//
// One reading asks first (F1, Tec-Life #155 rev. 5 §7.3). Since the redesign reached everyone, mounting the
// three at once sent every person who opens Me three admin requests and three 403s. Now the step-days reading
// is mounted alone — its «deletion open» answer is admin-only too, so it says `onAvailable` for an admin in
// every state the section showed before — and the other two are mounted only after it has. That answer gates
// the NUMBER of requests; it grants nothing: each of the other two routes is refused or answered by the service
// on its own, exactly as before. The trade-off: if the step-days route fails (5xx, network) for an admin, the
// other two are not asked either and the section stays empty. There is no automatic retry — the next opening of
// Me (a new mount) asks again, once.
//
// Each reading says `onAvailable` once the service answered it with a reading and it has rendered — AVAILABLE, not visible:
// the readings render inside the region, which stays `hidden` until the fold is opened. Until one of them says
// so, this section draws nothing at all — no heading, no space — so a person who is not an admin never sees
// that it exists.
//
// A plain <details> could not do this: its <summary> is drawn whether or not anything inside it is.
// The fold is a button (aria-expanded) over a region that is `hidden` while closed; the two change together.
import { useCallback, useId, useState } from 'react';
import { C } from '@/lib-client/palette';
import { useTranslation } from '@/lib/i18n';
import { meCopy } from '@/lib/life/me-copy';
import { SessionReading } from '../../components/SessionReading';
import { OutcomesReading } from '../../components/OutcomesReading';
import { StepDaysReading } from '../../components/StepDaysReading';

export function AdminReadings() {
  const { locale } = useTranslation();
  const m = meCopy(locale);
  const [shown, setShown] = useState(false);
  // The first reading has answered as only an admin's can: the other two may now ask. Never set back to false.
  const [askOthers, setAskOthers] = useState(false);
  const [open, setOpen] = useState(false);
  const onAvailable = useCallback(() => setShown(true), []);
  const onFirstAvailable = useCallback(() => { setShown(true); setAskOthers(true); }, []);
  const regionId = useId();

  return (
    <section data-testid="admin-readings" hidden={!shown}>
      {shown && (
        <button type="button" data-testid="admin-readings-toggle" aria-expanded={open} aria-controls={regionId}
          onClick={() => setOpen((o) => !o)}
          style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', background: 'transparent',
            border: 'none', padding: 0, color: C.text, fontSize: 15, fontWeight: 700 }}>
          <span>{m.adminReadings}</span>
          <span aria-hidden="true" style={{ color: C.subtext, fontSize: 14, lineHeight: 1 }}>{open ? '⌃' : '⌄'}</span>
        </button>
      )}
      <div id={regionId} data-testid="admin-readings-region" hidden={!open}>
        {askOthers && <SessionReading onAvailable={onAvailable} />}
        {askOthers && <OutcomesReading onAvailable={onAvailable} />}
        <StepDaysReading onAvailable={onFirstAvailable} />
      </div>
    </section>
  );
}
