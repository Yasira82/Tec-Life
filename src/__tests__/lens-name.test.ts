/**
 * «My mirror» is «عدسة» / «Lens» (owner, 4 Dec 2026; docs/REDESIGN_ROLLOUT_DESIGN.md §4). The tab label and every
 * shown mention change in the 12 languages; internal names (`mirror` keys, MirrorView, test ids) stay. This pins
 * both: the new label in each language, and no shown string left with the old one.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LOCALES } from '@/lib/i18n/locales';
import { DICTIONARIES } from '@/lib/i18n/dictionaries';
import { budgetCopy } from '@/lib/life/budget-copy';

const LENS: Record<string, string> = {
  ar: 'عدسة', en: 'Lens', es: 'Lente', fr: 'Loupe', pt: 'Lente', tr: 'Mercek',
  ru: 'Линза', hi: 'लेंस', id: 'Lensa', vi: 'Lăng kính', ko: '렌즈', zh: '透镜',
};
const OLD = ['My mirror', 'مرآتي', 'Mi espejo', 'Mon miroir', 'Meu espelho', 'Aynam', 'Моё зеркало', 'मेरा आईना',
  'Cerminku', 'Tấm gương', '내 거울', '나의 거울', '我的镜子'];

describe('«Lens» in every language', () => {
  it('covers the 12 languages', () => expect(Object.keys(LENS).sort()).toEqual(LOCALES.map((l) => l.code).sort()));
  it.each(Object.entries(LENS))('%s: the tab and the budget note say «%s»', (loc, word) => {
    expect(DICTIONARIES[loc as keyof typeof DICTIONARIES].life.v2.tabs.mirror).toBe(word);
    expect(budgetCopy(loc as never).source).toContain(word);
  });
});

/** Every shown string: the copy modules and the dictionaries, with comments removed. */
function shownSources(): string[] {
  const dirs = ['src/lib/life', 'src/lib/i18n/dictionaries'];
  return dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) =>
    readFileSync(join(d, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')));
}

describe('no shown string keeps the old name', () => {
  it.each(OLD)('%s', (old) => {
    expect(shownSources().filter((src) => src.includes(old))).toEqual([]);
  });
});
