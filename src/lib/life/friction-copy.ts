// The words of C1 — Life Friction (approved Mockup 2: «اليوم — نقطة تعطيل واحدة», «أهدافي — حالة كل هدف»), in all
// twelve languages. The rule for every sentence (plan §4 C1, risk «tone»): describe the state of the records,
// never judge the person — no «you failed», no «you should», no «only». `{n}` a number, `{d}` dates, `{l}` the
// person's own measure label. A missing language falls back to English.
import type { Locale } from '@/lib/i18n/locales';
import type { FrictionMethod } from './friction';

type BaseMethod = Exclude<FrictionMethod, 'progress_stopped'>;

/** The words of the first four rules, as stored per language. C1-advanced's rule is merged in below (PROGRESS). */
interface StoredCopy {
  /** Today's card title. */
  title: string;
  /** Short state next to a goal (goal rules only). */
  badge: Record<'no_steps' | 'steps_none_ticked', string>;
  state: Record<BaseMethod, string>;
  /** An optional way forward — always with «or leave it» where it is a suggestion. */
  hint: Partial<Record<FrictionMethod, string>>;
  action: { firstStep: string; withCoach: string; openGoals: string };
  how: string;
  /** «How do we know this?» — the record itself (owner review of #144). */
  src: { lastChange: string; stepsHead: string; answer: string; measure: string; openGoal: string; openJourney: string };
  method: Record<BaseMethod, string>;
  review: Record<BaseMethod, string>;
}

export interface FrictionCopy extends Omit<StoredCopy, 'badge' | 'state' | 'method' | 'review' | 'src'> {
  /** `progress_stopped`'s badge takes `{d}`, the day of the last logged step. */
  badge: Record<'no_steps' | 'steps_none_ticked' | 'progress_stopped', string>;
  state: Record<FrictionMethod, string>;
  method: Record<FrictionMethod, string>;
  review: Record<FrictionMethod, string>;
  src: StoredCopy['src'] & { lastStep: string };
}

const en: StoredCopy = {
  title: 'Where did the journey stop?',
  badge: { no_steps: 'No steps', steps_none_ticked: 'Steps not followed up' },
  state: {
    no_steps: 'The goal is there, but no step is written for it.',
    steps_none_ticked: '{n} steps, and none of them is ticked yet.',
    not_yet_3_in_a_row: 'Your step was «not yet» 3 days in a row.',
    measure_without_followup: 'You recorded your number («{l}») before the step, and not after it.',
  },
  hint: {
    not_yet_3_in_a_row: 'The step may be bigger than the day. You can make it smaller with your coach, or leave it as it is.',
    measure_without_followup: 'You can record it from «My journey» in «Me», or leave it.',
  },
  action: { firstStep: 'Write the first step', withCoach: 'Make it smaller with your coach', openGoals: 'Open My goals' },
  how: 'How do we know this?',
    src: { lastChange: 'Last change to the goal: {d} — not when this began.', stepsHead: 'The goal’s step lines:', answer: '{d} — «not yet»', measure: '«{l}»: {v} before the step, recorded on {d}. No number after it yet.', openGoal: 'Open the goal', openJourney: 'Open My journey' },
  method: {
    no_steps: 'The goal’s description has no step line.',
    steps_none_ticked: 'The goal has {n} step lines, none of them is ticked, and it was last changed before today.',
    not_yet_3_in_a_row: 'Your answers on this step: {d} — «not yet». The rule: 3 «not yet» answers in a row on the same step.',
    measure_without_followup: 'Your value before the step was recorded on {d}; the «after» question has not been answered.',
  },
  review: {
    no_steps: 'Checked again on any change to the goal.',
    steps_none_ticked: 'Checked again on any change to the goal.',
    not_yet_3_in_a_row: 'Checked again on any new answer to the step.',
    measure_without_followup: 'Checked again when the «after» number is recorded.',
  },
};

const COPY: Partial<Record<Locale, StoredCopy>> = {
  en,
  ar: {
    title: 'أين توقفت الرحلة؟',
    badge: { no_steps: 'لا توجد خطوات', steps_none_ticked: 'خطوات بلا متابعة' },
    state: {
      no_steps: 'الهدف موجود، لكن لا توجد خطوة واحدة مكتوبة له.',
      steps_none_ticked: '{n} خطوات، ولم تُعلَّم أي منها بعد.',
      not_yet_3_in_a_row: 'خطوتك «ليس بعد» ٣ أيام متتالية.',
      measure_without_followup: 'سجّلت رقمك («{l}») قبل الخطوة، ولم تسجّله بعدها.',
    },
    hint: {
      not_yet_3_in_a_row: 'قد تكون الخطوة أكبر من اليوم. يمكنك تصغيرها مع مدربك، أو تركها كما هي.',
      measure_without_followup: 'يمكنك تسجيله من «رحلتي» في «أنا»، أو تركه.',
    },
    action: { firstStep: 'اكتب أول خطوة', withCoach: 'صغّرها مع مدربك', openGoals: 'افتح أهدافي' },
    how: 'كيف عرفنا هذا؟',
    src: { lastChange: 'آخر تعديل على الهدف: {d} — وليس تاريخ بداية التعطّل.', stepsHead: 'أسطر الخطوات في الهدف:', answer: '{d} — «ليس بعد»', measure: '«{l}»: {v} قبل الخطوة، مسجّل يوم {d}. لا يوجد رقم بعدها بعد.', openGoal: 'افتح الهدف', openJourney: 'افتح رحلتي' },
    method: {
      no_steps: 'وصف الهدف لا يحتوي أي سطر خطوة.',
      steps_none_ticked: 'للهدف {n} أسطر خطوات، ولا واحد منها معلَّم، وآخر تعديل عليه قبل اليوم.',
      not_yet_3_in_a_row: 'إجاباتك على هذه الخطوة: {d} «ليس بعد». الطريقة: ٣ إجابات «ليس بعد» متتالية على نفس الخطوة.',
      measure_without_followup: 'قيمتك قبل الخطوة مسجّلة يوم {d}، وسؤال «بعدها» لم يُجب بعد.',
    },
    review: {
      no_steps: 'يُراجَع عند أي تعديل على الهدف.',
      steps_none_ticked: 'يُراجَع عند أي تعديل على الهدف.',
      not_yet_3_in_a_row: 'يُراجَع عند أي إجابة جديدة على الخطوة.',
      measure_without_followup: 'يُراجَع عند تسجيل الرقم بعد الخطوة.',
    },
  },
  es: {
    title: '¿Dónde se detuvo el camino?',
    badge: { no_steps: 'Sin pasos', steps_none_ticked: 'Pasos sin seguimiento' },
    state: {
      no_steps: 'La meta existe, pero no tiene ningún paso escrito.',
      steps_none_ticked: '{n} pasos, y ninguno está marcado todavía.',
      not_yet_3_in_a_row: 'Tu paso fue «todavía no» 3 días seguidos.',
      measure_without_followup: 'Registraste tu número («{l}») antes del paso, y no después.',
    },
    hint: {
      not_yet_3_in_a_row: 'Quizá el paso es más grande que el día. Puedes hacerlo más pequeño con tu coach, o dejarlo como está.',
      measure_without_followup: 'Puedes registrarlo desde «Mi camino» en «Yo», o dejarlo.',
    },
    action: { firstStep: 'Escribe el primer paso', withCoach: 'Hazlo más pequeño con tu coach', openGoals: 'Abrir Mis metas' },
    how: '¿Cómo lo sabemos?',
    src: { lastChange: 'Último cambio en la meta: {d} — no es cuándo empezó esto.', stepsHead: 'Las líneas de pasos de la meta:', answer: '{d} — «todavía no»', measure: '«{l}»: {v} antes del paso, registrado el {d}. Aún no hay número después.', openGoal: 'Abrir la meta', openJourney: 'Abrir Mi camino' },
    method: {
      no_steps: 'La descripción de la meta no tiene ninguna línea de paso.',
      steps_none_ticked: 'La meta tiene {n} líneas de pasos, ninguna está marcada, y su último cambio fue antes de hoy.',
      not_yet_3_in_a_row: 'Tus respuestas a este paso: {d} — «todavía no». La regla: 3 respuestas «todavía no» seguidas en el mismo paso.',
      measure_without_followup: 'Tu valor antes del paso se registró el {d}; la pregunta del «después» no tiene respuesta.',
    },
    review: {
      no_steps: 'Se revisa con cualquier cambio en la meta.', steps_none_ticked: 'Se revisa con cualquier cambio en la meta.',
      not_yet_3_in_a_row: 'Se revisa con cada nueva respuesta al paso.', measure_without_followup: 'Se revisa al registrar el número del después.',
    },
  },
  fr: {
    title: 'Où le parcours s’est-il arrêté ?',
    badge: { no_steps: 'Aucune étape', steps_none_ticked: 'Étapes sans suivi' },
    state: {
      no_steps: 'L’objectif existe, mais aucune étape n’est écrite.',
      steps_none_ticked: '{n} étapes, et aucune n’est encore cochée.',
      not_yet_3_in_a_row: 'Votre étape a été «pas encore» 3 jours de suite.',
      measure_without_followup: 'Vous avez noté votre chiffre («{l}») avant l’étape, et pas après.',
    },
    hint: {
      not_yet_3_in_a_row: 'L’étape est peut-être plus grande que la journée. Vous pouvez la réduire avec votre coach, ou la laisser telle quelle.',
      measure_without_followup: 'Vous pouvez le noter depuis «Mon parcours» dans «Moi», ou le laisser.',
    },
    action: { firstStep: 'Écrire la première étape', withCoach: 'La réduire avec votre coach', openGoals: 'Ouvrir Mes objectifs' },
    how: 'Comment le savons-nous ?',
    src: { lastChange: 'Dernière modification de l’objectif : {d} — pas le début de ceci.', stepsHead: 'Les lignes d’étapes de l’objectif :', answer: '{d} — «pas encore»', measure: '«{l}» : {v} avant l’étape, noté le {d}. Pas encore de chiffre après.', openGoal: 'Ouvrir l’objectif', openJourney: 'Ouvrir Mon parcours' },
    method: {
      no_steps: 'La description de l’objectif n’a aucune ligne d’étape.',
      steps_none_ticked: 'L’objectif a {n} lignes d’étapes, aucune n’est cochée, et sa dernière modification date d’avant aujourd’hui.',
      not_yet_3_in_a_row: 'Vos réponses à cette étape : {d} — «pas encore». La règle : 3 réponses «pas encore» de suite sur la même étape.',
      measure_without_followup: 'Votre valeur avant l’étape a été notée le {d} ; la question «après» n’a pas de réponse.',
    },
    review: {
      no_steps: 'Revu à chaque modification de l’objectif.', steps_none_ticked: 'Revu à chaque modification de l’objectif.',
      not_yet_3_in_a_row: 'Revu à chaque nouvelle réponse à l’étape.', measure_without_followup: 'Revu quand le chiffre «après» est noté.',
    },
  },
  pt: {
    title: 'Onde a jornada parou?',
    badge: { no_steps: 'Sem passos', steps_none_ticked: 'Passos sem acompanhamento' },
    state: {
      no_steps: 'A meta existe, mas não tem nenhum passo escrito.',
      steps_none_ticked: '{n} passos, e nenhum está marcado ainda.',
      not_yet_3_in_a_row: 'Seu passo foi «ainda não» 3 dias seguidos.',
      measure_without_followup: 'Você registrou seu número («{l}») antes do passo, e não depois.',
    },
    hint: {
      not_yet_3_in_a_row: 'Talvez o passo seja maior que o dia. Você pode diminuí-lo com seu coach, ou deixá-lo como está.',
      measure_without_followup: 'Você pode registrá-lo em «Minha jornada» em «Eu», ou deixar.',
    },
    action: { firstStep: 'Escrever o primeiro passo', withCoach: 'Diminuir com seu coach', openGoals: 'Abrir Minhas metas' },
    how: 'Como sabemos disso?',
    src: { lastChange: 'Última alteração na meta: {d} — não é quando isto começou.', stepsHead: 'As linhas de passos da meta:', answer: '{d} — «ainda não»', measure: '«{l}»: {v} antes do passo, registrado em {d}. Ainda sem número depois.', openGoal: 'Abrir a meta', openJourney: 'Abrir Minha jornada' },
    method: {
      no_steps: 'A descrição da meta não tem nenhuma linha de passo.',
      steps_none_ticked: 'A meta tem {n} linhas de passos, nenhuma está marcada, e a última mudança foi antes de hoje.',
      not_yet_3_in_a_row: 'Suas respostas a este passo: {d} — «ainda não». A regra: 3 respostas «ainda não» seguidas no mesmo passo.',
      measure_without_followup: 'Seu valor antes do passo foi registrado em {d}; a pergunta do «depois» não foi respondida.',
    },
    review: {
      no_steps: 'Revisto a cada mudança na meta.', steps_none_ticked: 'Revisto a cada mudança na meta.',
      not_yet_3_in_a_row: 'Revisto a cada nova resposta ao passo.', measure_without_followup: 'Revisto quando o número do depois for registrado.',
    },
  },
  tr: {
    title: 'Yolculuk nerede durdu?',
    badge: { no_steps: 'Adım yok', steps_none_ticked: 'Takip edilmeyen adımlar' },
    state: {
      no_steps: 'Hedef var, ama ona yazılmış tek bir adım yok.',
      steps_none_ticked: '{n} adım var ve henüz hiçbiri işaretlenmedi.',
      not_yet_3_in_a_row: 'Adımın 3 gün üst üste «henüz değil» oldu.',
      measure_without_followup: 'Sayını («{l}») adımdan önce kaydettin, sonra kaydetmedin.',
    },
    hint: {
      not_yet_3_in_a_row: 'Adım günden büyük olabilir. Koçunla küçültebilir ya da olduğu gibi bırakabilirsin.',
      measure_without_followup: '«Ben» bölümündeki «Yolculuğum»dan kaydedebilir ya da bırakabilirsin.',
    },
    action: { firstStep: 'İlk adımı yaz', withCoach: 'Koçunla küçült', openGoals: 'Hedeflerimi aç' },
    how: 'Bunu nereden biliyoruz?',
    src: { lastChange: 'Hedefteki son değişiklik: {d} — bunun başladığı tarih değil.', stepsHead: 'Hedefin adım satırları:', answer: '{d} — «henüz değil»', measure: '«{l}»: adımdan önce {v}, {d} tarihinde kaydedildi. Sonrası için henüz sayı yok.', openGoal: 'Hedefi aç', openJourney: 'Yolculuğumu aç' },
    method: {
      no_steps: 'Hedefin açıklamasında hiç adım satırı yok.',
      steps_none_ticked: 'Hedefin {n} adım satırı var, hiçbiri işaretli değil ve son değişikliği bugünden önce.',
      not_yet_3_in_a_row: 'Bu adıma cevapların: {d} — «henüz değil». Kural: aynı adıma üst üste 3 «henüz değil» cevabı.',
      measure_without_followup: 'Adımdan önceki değerin {d} tarihinde kaydedildi; «sonra» sorusu cevaplanmadı.',
    },
    review: {
      no_steps: 'Hedefteki her değişiklikte yeniden bakılır.', steps_none_ticked: 'Hedefteki her değişiklikte yeniden bakılır.',
      not_yet_3_in_a_row: 'Adıma verilen her yeni cevapta yeniden bakılır.', measure_without_followup: '«Sonra» sayısı kaydedilince yeniden bakılır.',
    },
  },
  ru: {
    title: 'Где остановился путь?',
    badge: { no_steps: 'Нет шагов', steps_none_ticked: 'Шаги без отметок' },
    state: {
      no_steps: 'Цель есть, но для неё не записано ни одного шага.',
      steps_none_ticked: 'Шагов: {n}, и ни один ещё не отмечен.',
      not_yet_3_in_a_row: 'Ваш шаг был «ещё нет» 3 дня подряд.',
      measure_without_followup: 'Вы записали число («{l}») до шага, но не после.',
    },
    hint: {
      not_yet_3_in_a_row: 'Возможно, шаг больше, чем день. Можно уменьшить его с коучем или оставить как есть.',
      measure_without_followup: 'Его можно записать в «Мой путь» в разделе «Я» — или оставить.',
    },
    action: { firstStep: 'Записать первый шаг', withCoach: 'Уменьшить с коучем', openGoals: 'Открыть Мои цели' },
    how: 'Откуда мы это знаем?',
    src: { lastChange: 'Последнее изменение цели: {d} — это не начало ситуации.', stepsHead: 'Строки шагов цели:', answer: '{d} — «ещё нет»', measure: '«{l}»: {v} до шага, записано {d}. Числа «после» пока нет.', openGoal: 'Открыть цель', openJourney: 'Открыть Мой путь' },
    method: {
      no_steps: 'В описании цели нет ни одной строки шага.',
      steps_none_ticked: 'У цели строк шагов: {n}, ни одна не отмечена, и последнее изменение было до сегодняшнего дня.',
      not_yet_3_in_a_row: 'Ваши ответы на этот шаг: {d} — «ещё нет». Правило: 3 ответа «ещё нет» подряд на один шаг.',
      measure_without_followup: 'Значение до шага записано {d}; на вопрос «после» ответа нет.',
    },
    review: {
      no_steps: 'Пересматривается при любом изменении цели.', steps_none_ticked: 'Пересматривается при любом изменении цели.',
      not_yet_3_in_a_row: 'Пересматривается при каждом новом ответе на шаг.', measure_without_followup: 'Пересматривается, когда записано число «после».',
    },
  },
  hi: {
    title: 'यात्रा कहाँ रुकी?',
    badge: { no_steps: 'कोई कदम नहीं', steps_none_ticked: 'कदमों पर आगे कुछ नहीं' },
    state: {
      no_steps: 'लक्ष्य है, पर उसके लिए एक भी कदम लिखा नहीं है।',
      steps_none_ticked: '{n} कदम हैं, और अभी किसी पर निशान नहीं लगा।',
      not_yet_3_in_a_row: 'आपका कदम लगातार 3 दिन «अभी नहीं» रहा।',
      measure_without_followup: 'आपने अपनी संख्या («{l}») कदम से पहले दर्ज की, बाद में नहीं।',
    },
    hint: {
      not_yet_3_in_a_row: 'हो सकता है कदम दिन से बड़ा हो। आप इसे अपने कोच के साथ छोटा कर सकते हैं, या जैसा है वैसा छोड़ सकते हैं।',
      measure_without_followup: 'आप इसे «मैं» में «मेरी यात्रा» से दर्ज कर सकते हैं, या छोड़ सकते हैं।',
    },
    action: { firstStep: 'पहला कदम लिखें', withCoach: 'कोच के साथ छोटा करें', openGoals: 'मेरे लक्ष्य खोलें' },
    how: 'हमें यह कैसे पता?',
    src: { lastChange: 'लक्ष्य में आख़िरी बदलाव: {d} — यह शुरू होने की तारीख़ नहीं है।', stepsHead: 'लक्ष्य की कदम-पंक्तियाँ:', answer: '{d} — «अभी नहीं»', measure: '«{l}»: कदम से पहले {v}, {d} को दर्ज। बाद की संख्या अभी नहीं।', openGoal: 'लक्ष्य खोलें', openJourney: 'मेरी यात्रा खोलें' },
    method: {
      no_steps: 'लक्ष्य के विवरण में कोई कदम-पंक्ति नहीं है।',
      steps_none_ticked: 'लक्ष्य में {n} कदम-पंक्तियाँ हैं, किसी पर निशान नहीं है, और उसमें आख़िरी बदलाव आज से पहले हुआ।',
      not_yet_3_in_a_row: 'इस कदम पर आपके जवाब: {d} — «अभी नहीं»। नियम: एक ही कदम पर लगातार 3 «अभी नहीं»।',
      measure_without_followup: 'कदम से पहले का मान {d} को दर्ज हुआ; «बाद में» का सवाल अनुत्तरित है।',
    },
    review: {
      no_steps: 'लक्ष्य में किसी भी बदलाव पर फिर देखा जाता है।', steps_none_ticked: 'लक्ष्य में किसी भी बदलाव पर फिर देखा जाता है।',
      not_yet_3_in_a_row: 'कदम पर हर नए जवाब पर फिर देखा जाता है।', measure_without_followup: '«बाद की» संख्या दर्ज होने पर फिर देखा जाता है।',
    },
  },
  id: {
    title: 'Di mana perjalanan berhenti?',
    badge: { no_steps: 'Tanpa langkah', steps_none_ticked: 'Langkah tanpa tindak lanjut' },
    state: {
      no_steps: 'Tujuannya ada, tapi belum ada satu langkah pun yang ditulis.',
      steps_none_ticked: '{n} langkah, dan belum ada yang dicentang.',
      not_yet_3_in_a_row: 'Langkahmu «belum» 3 hari berturut-turut.',
      measure_without_followup: 'Kamu mencatat angkamu («{l}») sebelum langkah, tapi tidak sesudahnya.',
    },
    hint: {
      not_yet_3_in_a_row: 'Mungkin langkahnya lebih besar dari harinya. Kamu bisa mengecilkannya bersama coach-mu, atau membiarkannya.',
      measure_without_followup: 'Kamu bisa mencatatnya dari «Perjalananku» di «Aku», atau membiarkannya.',
    },
    action: { firstStep: 'Tulis langkah pertama', withCoach: 'Kecilkan bersama coach', openGoals: 'Buka Tujuanku' },
    how: 'Dari mana kami tahu?',
    src: { lastChange: 'Perubahan terakhir pada tujuan: {d} — bukan kapan ini dimulai.', stepsHead: 'Baris langkah tujuan:', answer: '{d} — «belum»', measure: '«{l}»: {v} sebelum langkah, dicatat pada {d}. Belum ada angka sesudahnya.', openGoal: 'Buka tujuan', openJourney: 'Buka Perjalananku' },
    method: {
      no_steps: 'Deskripsi tujuan tidak punya baris langkah.',
      steps_none_ticked: 'Tujuan punya {n} baris langkah, tak satu pun dicentang, dan terakhir diubah sebelum hari ini.',
      not_yet_3_in_a_row: 'Jawabanmu untuk langkah ini: {d} — «belum». Aturannya: 3 jawaban «belum» berturut-turut pada langkah yang sama.',
      measure_without_followup: 'Nilaimu sebelum langkah tercatat pada {d}; pertanyaan «sesudah» belum dijawab.',
    },
    review: {
      no_steps: 'Dicek ulang tiap ada perubahan pada tujuan.', steps_none_ticked: 'Dicek ulang tiap ada perubahan pada tujuan.',
      not_yet_3_in_a_row: 'Dicek ulang tiap ada jawaban baru untuk langkah.', measure_without_followup: 'Dicek ulang saat angka «sesudah» dicatat.',
    },
  },
  vi: {
    title: 'Hành trình dừng ở đâu?',
    badge: { no_steps: 'Chưa có bước', steps_none_ticked: 'Bước chưa được theo dõi' },
    state: {
      no_steps: 'Mục tiêu đã có, nhưng chưa có bước nào được viết.',
      steps_none_ticked: '{n} bước, và chưa bước nào được đánh dấu.',
      not_yet_3_in_a_row: 'Bước của bạn «chưa» 3 ngày liên tiếp.',
      measure_without_followup: 'Bạn đã ghi con số («{l}») trước bước, nhưng chưa ghi sau đó.',
    },
    hint: {
      not_yet_3_in_a_row: 'Có thể bước này lớn hơn một ngày. Bạn có thể làm nhỏ nó cùng huấn luyện viên, hoặc để nguyên.',
      measure_without_followup: 'Bạn có thể ghi nó từ «Hành trình của tôi» trong «Tôi», hoặc để đó.',
    },
    action: { firstStep: 'Viết bước đầu tiên', withCoach: 'Làm nhỏ cùng huấn luyện viên', openGoals: 'Mở Mục tiêu của tôi' },
    how: 'Làm sao chúng tôi biết?',
    src: { lastChange: 'Lần sửa mục tiêu gần nhất: {d} — không phải lúc việc này bắt đầu.', stepsHead: 'Các dòng bước của mục tiêu:', answer: '{d} — «chưa»', measure: '«{l}»: {v} trước bước, ghi ngày {d}. Chưa có con số sau đó.', openGoal: 'Mở mục tiêu', openJourney: 'Mở Hành trình của tôi' },
    method: {
      no_steps: 'Mô tả mục tiêu không có dòng bước nào.',
      steps_none_ticked: 'Mục tiêu có {n} dòng bước, không dòng nào được đánh dấu, và lần thay đổi cuối là trước hôm nay.',
      not_yet_3_in_a_row: 'Câu trả lời của bạn cho bước này: {d} — «chưa». Quy tắc: 3 câu trả lời «chưa» liên tiếp cho cùng một bước.',
      measure_without_followup: 'Giá trị trước bước được ghi vào {d}; câu hỏi «sau đó» chưa được trả lời.',
    },
    review: {
      no_steps: 'Xem lại khi mục tiêu có bất kỳ thay đổi nào.', steps_none_ticked: 'Xem lại khi mục tiêu có bất kỳ thay đổi nào.',
      not_yet_3_in_a_row: 'Xem lại với mỗi câu trả lời mới cho bước.', measure_without_followup: 'Xem lại khi con số «sau» được ghi.',
    },
  },
  ko: {
    title: '여정은 어디서 멈췄나요?',
    badge: { no_steps: '단계 없음', steps_none_ticked: '체크되지 않은 단계' },
    state: {
      no_steps: '목표는 있지만 적힌 단계가 하나도 없습니다.',
      steps_none_ticked: '단계 {n}개 중 아직 체크된 것이 없습니다.',
      not_yet_3_in_a_row: '단계가 3일 연속 «아직»이었습니다.',
      measure_without_followup: '단계 전에 숫자(«{l}»)를 기록했지만, 그 후에는 기록하지 않았습니다.',
    },
    hint: {
      not_yet_3_in_a_row: '단계가 하루보다 클 수 있습니다. 코치와 함께 작게 만들거나 그대로 둘 수 있습니다.',
      measure_without_followup: '«나»의 «나의 여정»에서 기록하거나 그대로 둘 수 있습니다.',
    },
    action: { firstStep: '첫 단계 쓰기', withCoach: '코치와 작게 만들기', openGoals: '내 목표 열기' },
    how: '어떻게 알았나요?',
    src: { lastChange: '목표의 마지막 변경: {d} — 이 상황이 시작된 날짜가 아닙니다.', stepsHead: '목표의 단계 줄:', answer: '{d} — «아직»', measure: '«{l}»: 단계 전 {v}, {d}에 기록. 아직 후 숫자가 없습니다.', openGoal: '목표 열기', openJourney: '나의 여정 열기' },
    method: {
      no_steps: '목표 설명에 단계 줄이 없습니다.',
      steps_none_ticked: '목표에 단계 줄이 {n}개 있고, 체크된 줄이 없으며, 마지막 변경이 오늘 이전입니다.',
      not_yet_3_in_a_row: '이 단계에 대한 답: {d} — «아직». 규칙: 같은 단계에 연속 3번 «아직».',
      measure_without_followup: '단계 전 값이 {d}에 기록되었고, «후» 질문에는 답하지 않았습니다.',
    },
    review: {
      no_steps: '목표가 바뀔 때마다 다시 확인합니다.', steps_none_ticked: '목표가 바뀔 때마다 다시 확인합니다.',
      not_yet_3_in_a_row: '단계에 새 답이 있을 때마다 다시 확인합니다.', measure_without_followup: '«후» 숫자가 기록되면 다시 확인합니다.',
    },
  },
  zh: {
    title: '旅程停在了哪里？',
    badge: { no_steps: '没有步骤', steps_none_ticked: '步骤未跟进' },
    state: {
      no_steps: '目标已有，但还没有写下任何步骤。',
      steps_none_ticked: '共 {n} 个步骤，还没有一个被勾选。',
      not_yet_3_in_a_row: '你的这一步连续 3 天是«还没有»。',
      measure_without_followup: '你在这一步之前记录了数字（«{l}»），之后没有记录。',
    },
    hint: {
      not_yet_3_in_a_row: '这一步可能比一天能做的更大。你可以和教练一起把它变小，或保持不变。',
      measure_without_followup: '你可以在«我»的«我的旅程»中记录它，或者先放着。',
    },
    action: { firstStep: '写下第一步', withCoach: '和教练一起变小', openGoals: '打开我的目标' },
    how: '我们怎么知道的？',
    src: { lastChange: '目标最后一次修改：{d}——不是这一情况开始的日期。', stepsHead: '目标中的步骤行：', answer: '{d}——«还没有»', measure: '«{l}»：这一步之前为 {v}，记录于 {d}。之后还没有数字。', openGoal: '打开目标', openJourney: '打开我的旅程' },
    method: {
      no_steps: '目标描述中没有任何步骤行。',
      steps_none_ticked: '目标有 {n} 行步骤，没有一行被勾选，且最后一次改动在今天之前。',
      not_yet_3_in_a_row: '你对这一步的回答：{d}——«还没有»。规则：同一步骤连续 3 次回答«还没有»。',
      measure_without_followup: '这一步之前的数值记录于 {d}；«之后»的问题还没有回答。',
    },
    review: {
      no_steps: '目标有任何改动时重新检查。', steps_none_ticked: '目标有任何改动时重新检查。',
      not_yet_3_in_a_row: '每次对这一步有新回答时重新检查。', measure_without_followup: '记录«之后»的数字时重新检查。',
    },
  },
};

// C1-advanced — «progress stopped since…» (docs/C1_ADVANCED_DESIGN.md, rev. 3, D6): the record, never the person.
// `{d}` the day of the last logged step; `{n}` the calendar days since it. No «you stopped», no «only».
interface ProgressWords { badge: string; state: string; hint: string; method: string; review: string; lastStep: string }
const PROGRESS: Partial<Record<Locale, ProgressWords>> & { en: ProgressWords } = {
  en: {
    badge: 'No progress logged since {d}',
    state: 'The last progress logged on this goal was on {d}. Nothing has been logged since — {n} days.',
    hint: 'You can log progress on the goal, or leave it as it is.',
    method: 'The rule: an active goal with logged progress, and no step logged for 14 days or more. Today is {n} days after the last one.',
    review: 'Checked again whenever progress is logged, and on every visit.',
    lastStep: 'Last step logged: {d}. A correction (lowering the total) is not counted as a step.',
  },
  ar: {
    badge: 'لا تقدّم مسجّل منذ {d}',
    state: 'آخر تقدّم سُجّل في هذا الهدف كان يوم {d}. لم يُسجَّل شيء بعده — {n} يومًا.',
    hint: 'يمكنك تسجيل تقدّم في الهدف، أو تركه كما هو.',
    method: 'القاعدة: هدف نشط سُجّل فيه تقدّم، ولم تُسجَّل فيه خطوة منذ ١٤ يومًا أو أكثر. اليوم بعد آخر خطوة بـ {n} يومًا.',
    review: 'يُراجَع عند تسجيل أي تقدّم، وفي كل زيارة.',
    lastStep: 'آخر خطوة مسجّلة: {d}. التصحيح (إنقاص المجموع) لا يُحسب خطوة.',
  },
  es: {
    badge: 'Sin avance registrado desde el {d}',
    state: 'El último avance registrado en esta meta fue el {d}. No se ha registrado nada desde entonces — {n} días.',
    hint: 'Puedes registrar un avance en la meta, o dejarla como está.',
    method: 'La regla: una meta activa con avances registrados y ningún paso registrado en 14 días o más. Hoy es {n} días después del último.',
    review: 'Se revisa al registrar cualquier avance, y en cada visita.',
    lastStep: 'Último paso registrado: {d}. Una corrección (bajar el total) no cuenta como paso.',
  },
  fr: {
    badge: 'Aucun progrès noté depuis le {d}',
    state: 'Le dernier progrès noté sur cet objectif date du {d}. Rien n’a été noté depuis — {n} jours.',
    hint: 'Tu peux noter un progrès sur l’objectif, ou le laisser tel quel.',
    method: 'La règle : un objectif actif avec des progrès notés, et aucune étape notée depuis 14 jours ou plus. Aujourd’hui, {n} jours après la dernière.',
    review: 'Revu à chaque progrès noté, et à chaque visite.',
    lastStep: 'Dernière étape notée : {d}. Une correction (baisser le total) ne compte pas comme une étape.',
  },
  pt: {
    badge: 'Nenhum progresso registrado desde {d}',
    state: 'O último progresso registrado nesta meta foi em {d}. Nada foi registrado desde então — {n} dias.',
    hint: 'Você pode registrar um progresso na meta, ou deixá-la como está.',
    method: 'A regra: uma meta ativa com progresso registrado e nenhum passo registrado há 14 dias ou mais. Hoje são {n} dias depois do último.',
    review: 'Revisado sempre que um progresso é registrado, e a cada visita.',
    lastStep: 'Último passo registrado: {d}. Uma correção (baixar o total) não conta como passo.',
  },
  tr: {
    badge: '{d} tarihinden beri ilerleme kaydı yok',
    state: 'Bu hedefe kaydedilen son ilerleme {d} tarihindeydi. O günden beri bir şey kaydedilmedi — {n} gün.',
    hint: 'Hedefe ilerleme kaydedebilir ya da olduğu gibi bırakabilirsin.',
    method: 'Kural: ilerleme kaydedilmiş, 14 gün veya daha uzun süredir adım kaydedilmemiş etkin bir hedef. Bugün son adımdan {n} gün sonra.',
    review: 'Her ilerleme kaydında ve her ziyarette yeniden kontrol edilir.',
    lastStep: 'Son kaydedilen adım: {d}. Bir düzeltme (toplamı azaltmak) adım sayılmaz.',
  },
  ru: {
    badge: 'Нет отмеченного прогресса с {d}',
    state: 'Последний прогресс по этой цели был отмечен {d}. С тех пор ничего не отмечено — {n} дн.',
    hint: 'Ты можешь отметить прогресс по цели или оставить её как есть.',
    method: 'Правило: активная цель с отмеченным прогрессом, где шаг не отмечался 14 дней или больше. Сегодня — {n} дн. после последнего.',
    review: 'Проверяется заново при каждом отмеченном прогрессе и при каждом посещении.',
    lastStep: 'Последний отмеченный шаг: {d}. Исправление (уменьшение суммы) шагом не считается.',
  },
  hi: {
    badge: '{d} से कोई प्रगति दर्ज नहीं',
    state: 'इस लक्ष्य पर आख़िरी प्रगति {d} को दर्ज हुई थी। उसके बाद कुछ दर्ज नहीं हुआ — {n} दिन।',
    hint: 'आप लक्ष्य पर प्रगति दर्ज कर सकते हैं, या उसे वैसे ही छोड़ सकते हैं।',
    method: 'नियम: एक सक्रिय लक्ष्य जिस पर प्रगति दर्ज हुई हो, और 14 दिन या उससे ज़्यादा से कोई कदम दर्ज न हुआ हो। आज आख़िरी कदम के {n} दिन बाद है।',
    review: 'हर बार प्रगति दर्ज होने पर, और हर बार आने पर फिर से जाँचा जाता है।',
    lastStep: 'आख़िरी दर्ज कदम: {d}। सुधार (कुल घटाना) को कदम नहीं गिना जाता।',
  },
  id: {
    badge: 'Tidak ada kemajuan dicatat sejak {d}',
    state: 'Kemajuan terakhir yang dicatat pada tujuan ini adalah tanggal {d}. Sejak itu tidak ada yang dicatat — {n} hari.',
    hint: 'Kamu bisa mencatat kemajuan pada tujuan ini, atau membiarkannya.',
    method: 'Aturannya: tujuan aktif yang pernah dicatat kemajuannya, dan tidak ada langkah dicatat selama 14 hari atau lebih. Hari ini {n} hari setelah yang terakhir.',
    review: 'Diperiksa lagi setiap kali kemajuan dicatat, dan di setiap kunjungan.',
    lastStep: 'Langkah terakhir dicatat: {d}. Koreksi (menurunkan total) tidak dihitung sebagai langkah.',
  },
  vi: {
    badge: 'Không có tiến độ được ghi từ {d}',
    state: 'Tiến độ gần nhất được ghi cho mục tiêu này là ngày {d}. Từ đó đến nay chưa ghi gì — {n} ngày.',
    hint: 'Bạn có thể ghi tiến độ cho mục tiêu, hoặc để nguyên.',
    method: 'Quy tắc: một mục tiêu đang hoạt động đã có tiến độ được ghi, và không có bước nào được ghi trong 14 ngày trở lên. Hôm nay là {n} ngày sau lần cuối.',
    review: 'Được kiểm tra lại mỗi khi ghi tiến độ, và mỗi lần mở.',
    lastStep: 'Bước được ghi gần nhất: {d}. Một lần sửa (giảm tổng) không được tính là một bước.',
  },
  ko: {
    badge: '{d} 이후 기록된 진행 없음',
    state: '이 목표에 마지막으로 기록된 진행은 {d}입니다. 그 이후로 기록된 것이 없습니다 — {n}일.',
    hint: '목표에 진행을 기록하거나, 그대로 둘 수 있습니다.',
    method: '규칙: 진행이 기록된 적 있는 활성 목표에 14일 이상 단계가 기록되지 않은 경우. 오늘은 마지막 기록 후 {n}일째입니다.',
    review: '진행을 기록할 때마다, 그리고 방문할 때마다 다시 확인합니다.',
    lastStep: '마지막으로 기록된 단계: {d}. 수정(합계를 줄이는 것)은 단계로 세지 않습니다.',
  },
  zh: {
    badge: '自 {d} 起没有记录进展',
    state: '这个目标上一次记录进展是在 {d}。此后没有记录 — {n} 天。',
    hint: '你可以为这个目标记录进展，或者保持原样。',
    method: '规则：一个记录过进展的进行中目标，14 天或更久没有记录步骤。今天距离上一次 {n} 天。',
    review: '每次记录进展时以及每次访问时都会重新检查。',
    lastStep: '最后记录的步骤：{d}。更正（减少总数）不算作一个步骤。',
  },
};

export const frictionCopy = (locale: Locale): FrictionCopy => {
  const b = COPY[locale] ?? en;
  const p = PROGRESS[locale] ?? PROGRESS.en;
  return {
    ...b,
    badge: { ...b.badge, progress_stopped: p.badge },
    state: { ...b.state, progress_stopped: p.state },
    hint: { ...b.hint, progress_stopped: p.hint },
    method: { ...b.method, progress_stopped: p.method },
    review: { ...b.review, progress_stopped: p.review },
    src: { ...b.src, lastStep: p.lastStep },
  };
};
/** For tests: every language with its own words for progress_stopped. */
export const PROGRESS_COPY_LOCALES = Object.keys(PROGRESS) as Locale[];
