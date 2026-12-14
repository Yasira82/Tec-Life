/**
 * Number + noun by the language's own plural rules (owner review of the Me screen, 3 Dec 2026): Arabic has six
 * categories and they are not «n ≤ 10» — 100 is `other`, 101 `one`, 102 `two`, 103 `few`, 111 `many`.
 */
import { describe, it, expect } from 'vitest';
import { pluralPhrase } from '@/lib/life/plural';
import { meCopy } from '@/lib/life/me-copy';
import { uiCopy } from '@/lib/life/ui-copy';
import { fill } from '@/lib/life/today-copy';

const ar = meCopy('ar').countForms!;
const en = meCopy('en').countForms!;

describe('pluralPhrase — the Arabic journey counts', () => {
  const cases: [number, string, string][] = [
    [0, 'لا ملخصات', 'لا محادثات'],
    [1, '١ ملخص', '١ محادثة'],
    [2, '٢ ملخص', '٢ محادثة'],              // `two`: the number with the singular — never «٢ ملخصان»
    [3, '٣ ملخصات', '٣ محادثات'],
    [10, '١٠ ملخصات', '١٠ محادثات'],
    [11, '١١ ملخصًا', '١١ محادثةً'],
    [18, '١٨ ملخصًا', '١٨ محادثةً'],
    [19, '١٩ ملخصًا', '١٩ محادثةً'],
    [20, '٢٠ ملخصًا', '٢٠ محادثةً'],
    [99, '٩٩ ملخصًا', '٩٩ محادثةً'],
    [100, '١٠٠ ملخص', '١٠٠ محادثة'],
    [101, '١٠١ ملخص', '١٠١ محادثة'],
    [102, '١٠٢ ملخص', '١٠٢ محادثة'],
    [103, '١٠٣ ملخصات', '١٠٣ محادثات'],
    [111, '١١١ ملخصًا', '١١١ محادثةً'],
  ];
  it.each(cases)('%i', (n, s, c) => {
    expect(pluralPhrase('ar', n, ar.s)).toBe(s);
    expect(pluralPhrase('ar', n, ar.c)).toBe(c);
  });

  it('«at least» wraps the whole phrase, at both read caps', () => {
    const m = meCopy('ar');
    expect(fill(m.atLeast, { n: pluralPhrase('ar', 500, ar.s) })).toBe('٥٠٠ ملخص على الأقل');
    expect(fill(m.atLeast, { n: pluralPhrase('ar', 200, ar.c) })).toBe('٢٠٠ محادثة على الأقل');
  });
});

describe('pluralPhrase — English', () => {
  it.each([[0, '0 summaries', '0 conversations'], [1, '1 summary', '1 conversation'], [2, '2 summaries', '2 conversations']] as const)(
    '%i', (n, s, c) => {
      expect(pluralPhrase('en', n, en.s)).toBe(s);
      expect(pluralPhrase('en', n, en.c)).toBe(c);
    });

  it('«at least» wraps the whole phrase', () => {
    expect(fill(meCopy('en').atLeast, { n: pluralPhrase('en', 500, en.s) })).toBe('at least 500 summaries');
  });
});

describe('Pro: when it ends', () => {
  it.each([
    [0, 'ينتهي اليوم'], [1, 'ينتهي بعد يوم واحد'], [2, 'ينتهي بعد يومين'], [3, 'ينتهي بعد ٣ أيام'],
    [10, 'ينتهي بعد ١٠ أيام'], [11, 'ينتهي بعد ١١ يومًا'], [19, 'ينتهي بعد ١٩ يومًا'], [30, 'ينتهي بعد ٣٠ يومًا'],
  ] as const)('Arabic %i', (n, text) => expect(uiCopy('ar').expires(n)).toBe(text));

  it.each([[0, 'Expires today'], [1, 'Expires in 1 day'], [2, 'Expires in 2 days'], [11, 'Expires in 11 days']] as const)(
    'English %i', (n, text) => expect(uiCopy('en').expires(n)).toBe(text));
});
