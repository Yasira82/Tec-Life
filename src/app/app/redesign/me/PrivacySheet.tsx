'use client';

// «Privacy and what the coach reads» (docs/ME_DRAWER_DESIGN.md §2 D-M3): ONE way in, THREE separate sections —
// what TEC AI may read (MePrivacy), «your words return» (MeWords) and «patterns in your days» (MePatterns).
// Their consents and data are not merged: each keeps its own switch, its own store and its own category.
// Nothing here is read before the sheet opens (§6).
//
// A deletion still refreshes what it changed (§7): `onDeleted` goes up to the shell, which raises Me's
// version; inside the sheet, turning the journey off re-keys the two sections that read from it.
import { useState } from 'react';
import { useTranslation } from '@/lib/i18n';
import { menuCopy } from '@/lib/life/menu-copy';
import { Sheet } from '../Sheet';
import { MePrivacy } from './MePrivacy';
import { MeWords } from './MeWords';
import { MePatterns } from './MePatterns';

export function PrivacySheet({ onClose, onDeleted }: {
  onClose: () => void; onDeleted: (cat: 'JOURNEY' | 'CONVERSATIONS') => void;
}) {
  const { locale } = useTranslation();
  const [journeyKey, setJourneyKey] = useState(0);
  const deleted = (cat: 'JOURNEY' | 'CONVERSATIONS') => {
    if (cat === 'JOURNEY') setJourneyKey((k) => k + 1);
    onDeleted(cat);
  };
  return (
    <Sheet title={menuCopy(locale).privacy} testId="privacy-sheet" onClose={onClose}>
      <MePrivacy onDeleted={deleted} />
      {/* B2 — «your words return»: its own section, never inside «What TEC AI may read». */}
      <MeWords key={`w-${journeyKey}`} />
      {/* C2 — Life Patterns: its own switch, beside «your words return»; optional, off until turned on. */}
      <MePatterns key={`p-${journeyKey}`} />
    </Sheet>
  );
}
