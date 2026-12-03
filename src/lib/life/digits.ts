// Digits that match the language of the screen (owner, 28 Nov 2026): Arabic screens show Arabic-Indic
// digits (٠-٩, decimal point «٫»), every other language keeps the digits it had.
//
// Only ever applied to numbers and to fixed copy — NEVER to what a person wrote (a goal's title, a
// step, a summary): their words stay exactly as typed.
import type { Locale } from '@/lib/i18n/locales';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** A number, or fixed copy holding numbers, in the screen's digits. */
export function localDigits(locale: Locale, v: string | number): string {
  const s = String(v);
  if (locale !== 'ar') return s;
  return s.replace(/(\d)\.(?=\d)/g, '$1٫').replace(/\d/g, (d) => AR_DIGITS[Number(d)]!);
}

/**
 * Fixed copy that also names codes — «M6», «(D5)» — in the screen's digits: a number is changed only
 * when it does not belong to a code (a run of digits right after a Latin letter is left as written).
 * No lookbehind: a regex with one is a SyntaxError where it is not supported (Safari before 16.4), and
 * that error stops the whole module, not just this function. A code is matched first and returned as is.
 */
export function localDigitsInCopy(locale: Locale, s: string): string {
  if (locale !== 'ar') return s;
  return s.replace(/[A-Za-z]\d+|\d+(?:\.\d+)?/g, (t) => (/^\d/.test(t) ? localDigits(locale, t) : t));
}
