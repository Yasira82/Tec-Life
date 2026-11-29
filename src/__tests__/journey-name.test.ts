/**
 * One name for the journey (owner, 29 Nov 2026: «رحلتي»). The button in «أنا» and on «اليوم» said «افتح رحلتي» and
 * the drawer it opened was titled «مسيرتي» — two names for one place. Arabic now says «رحلتي» everywhere.
 */
import { describe, it, expect } from 'vitest';
import { sessionCopy } from '@/lib/life/session-copy';
import { meCopy } from '@/lib/life/me-copy';
import { frictionCopy } from '@/lib/life/friction-copy';
import { ar } from '@/lib/i18n/dictionaries/ar';

describe('the journey has one name', () => {
  it('Arabic: the drawer is titled what the buttons call it', () => {
    expect(sessionCopy('ar').jTitle).toBe('رحلتي');
    expect(meCopy('ar').journey).toBe(sessionCopy('ar').jTitle);
    expect(meCopy('ar').openJourney).toContain(sessionCopy('ar').jTitle);
    expect(frictionCopy('ar').src.openJourney).toContain(sessionCopy('ar').jTitle);
  });

  it('English: the same', () => {
    expect(meCopy('en').journey).toBe(sessionCopy('en').jTitle);
  });

  it('the old name is gone from every Arabic text', () => {
    expect(JSON.stringify(sessionCopy('ar'))).not.toMatch(/مسير/);
    expect(JSON.stringify(ar)).not.toMatch(/مسير/);
  });
});
