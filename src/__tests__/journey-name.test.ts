/**
 * One name for the journey (owner, 29 Nov 2026: «رحلتي»). The button in «أنا» and on «اليوم» said «افتح رحلتي» and
 * the drawer it opened was titled «مسيرتي» — two names for one place. Arabic now says «رحلتي» everywhere.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  it.each([
    ['sessionCopy', () => sessionCopy('ar')],
    ['meCopy', () => meCopy('ar')],
    ['frictionCopy', () => frictionCopy('ar')],
    ['the ar dictionary', () => ar],
  ])('the old name is gone from %s (Arabic)', (_n, read) => {
    expect(JSON.stringify(read())).not.toMatch(/مسير/);
  });

  it('…and from every source file a screen can show, whatever module it is in', () => {
    const hits = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('__tests__'))
      .filter((f) => readFileSync(join('src', f), 'utf8').includes('مسير'));
    expect(hits).toEqual([]);
  });
});
