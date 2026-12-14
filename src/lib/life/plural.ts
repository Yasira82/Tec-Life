// A number and the noun it counts, in the screen's language (owner review of the Me screen, 3 Dec 2026).
//
// The form is chosen by the language's own plural rules (Intl.PluralRules), never by a threshold:
// Arabic has six categories, and they do not follow «n ≤ 10» (100 is `other`, 101 `one`, 102 `two`,
// 103 `few`, 111 `many`). The number is written in the screen's digits (localDigits).
//
// `zero` is used for 0 when it is given, in every language — so a count of nothing can be said as
// words («لا ملخصات», «Expires today») and not as a bare 0. A missing category falls back to `other`.
import type { Locale } from '@/lib/i18n/locales';
import { localDigits } from './digits';

export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** The form for `n`, with `{n}` replaced by `n` in the screen's digits. */
export function pluralPhrase(locale: Locale, n: number, forms: PluralForms): string {
  const cat: Intl.LDMLPluralRule = n === 0 && forms.zero !== undefined ? 'zero' : new Intl.PluralRules(locale).select(n);
  return (forms[cat] ?? forms.other).replace('{n}', localDigits(locale, n));
}
