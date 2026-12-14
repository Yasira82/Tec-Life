// The words of the owner's step-days reading (admin only; docs/C2_PATTERNS_DESIGN.md §10, D5). Like the outcomes
// reading, it is for one person: Arabic for Arabic, English for every other language. It counts days, never people's
// worth: a band is how many days were answered, not how well anyone did.
import type { Locale } from '@/lib/i18n';

export interface StepDaysCopy {
  title: string; hint: string; fewer: string;
  people: string; band: string; atLeast10: string;
  review: string; reviewReached: string; reviewNotYet: string;
  busy: string;
}

const en: StepDaysCopy = {
  title: 'Answered days — reading',
  hint: 'The last 30 days: how many people answered their step, and on how many days. Counts only — no name, no date, nothing anyone wrote. Your own days are left out.',
  fewer: 'fewer than 5',
  people: 'People who answered at least once',
  band: 'Answered on {r} days',
  atLeast10: 'Answered on 10 days or more',
  review: 'Review point for Patterns (D5): 5 people with 10 or more answered days in 30.',
  reviewReached: 'Reached — a review can be asked for. Nothing changes by itself.',
  reviewNotYet: 'Not reached yet.',
  busy: 'A deletion is in progress — this reading will be back in a minute.',
};

const ar: StepDaysCopy = {
  title: 'الأيام المُجاب عنها — القراءة',
  hint: 'آخر 30 يومًا: كم شخصًا أجاب عن خطوته، وفي كم يومًا. أعداد فقط — لا اسم ولا تاريخ ولا شيء مما كتبه أحد. أيامك أنت مستبعدة.',
  fewer: 'أقل من 5',
  people: 'أشخاص أجابوا مرة على الأقل',
  band: 'أجابوا في {r} من الأيام',
  atLeast10: 'أجابوا في 10 أيام أو أكثر',
  review: 'نقطة مراجعة الأنماط (D5): 5 أشخاص لكلٍّ منهم 10 أيام مُجاب عنها أو أكثر خلال 30 يومًا.',
  reviewReached: 'تحققت — يمكن طلب المراجعة. لا يتغيّر شيء من تلقاء نفسه.',
  reviewNotYet: 'لم تتحقق بعد.',
  busy: 'هناك حذف جارٍ — ستعود هذه القراءة بعد دقيقة.',
};

export function stepDaysCopy(locale: Locale): StepDaysCopy {
  return locale === 'ar' ? ar : en;
}
