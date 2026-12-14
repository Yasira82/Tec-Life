// The words of C2 · Life Patterns (docs/C2_PATTERNS_DESIGN.md rev. 5.1 §6, §9), in all twelve languages. A missing
// language falls back to English. `{n}` and `{d}` are numbers, `{a}` `{b}` dates, `{k}` a switch's own name.
//
// What the words may claim (§6): the two counts AS COUNTS, the period, «first observation». Never a percentage,
// «more», «better», «because», «helps», a recommendation or a trend. «Not enough» says what the comparison needs
// in general terms — never the person's own counts, never a target to reach (§5.1).
// Every sentence with a number is built so the number never governs a plural noun («days: {n}», «{d} of them»):
// the grammar is right for any count in every language.
import type { Locale } from '@/lib/i18n/locales';

export interface PatternsCopy {
  title: string; preliminary: string;
  after: string; other: string; caution: string;
  notEnough: string;
  how: string; rule: string; period: string;
  afterHead: string; otherHead: string; keptOn: string; leftOut: string; review: string;
  answer: { DONE: string; PARTLY: string; NOT_YET: string };
  meTitle: string; meDesc: string; needsJourney: string;
}

const en: PatternsCopy = {
  title: 'Noticed in your days', preliminary: 'First observation',
  after: 'Days right after you kept a summary: {n}. You did your step on {d} of them.',
  other: 'Your other days: {n}. You did your step on {d} of them.',
  caution: 'A comparison of your own days — it does not say the conversation is the reason.',
  notEnough: 'The comparison needs days of both kinds over at least two weeks. Your days are fine as they are; nothing is asked of you.',
  how: 'How do we know this?',
  rule: 'The rule: a day counts as «right after» when you kept a summary the calendar day before it. Each day counts once, with its best answer; «partly» is not «did it»; days with no answer are not counted.',
  period: 'Days read: {a} – {b}.',
  afterHead: 'Right after a summary', otherHead: 'Other days', keptOn: 'Summary kept on {d}',
  leftOut: 'Days not counted: {n} — the day an older summary was kept is not known.',
  review: 'Worked out again on every visit.',
  answer: { DONE: 'did it', PARTLY: 'partly', NOT_YET: 'not yet' },
  meTitle: 'Patterns in your days',
  meDesc: 'Life compares the days right after you kept a summary with your other days: on how many you did your step. It is worked out on your phone each time and nothing is stored. Off until you turn it on; Life works the same without it.',
  needsJourney: 'This works while «{k}» is on.',
};

const ar: PatternsCopy = {
  title: 'لاحظنا في أيامك', preliminary: 'ملاحظة أولية',
  after: 'الأيام التي تلي حفظ خلاصة مباشرة: {n}. عملت خطوتك في {d} منها.',
  other: 'باقي أيامك: {n}. عملت خطوتك في {d} منها.',
  caution: 'مقارنة بين أيامك فقط — لا تقول إن الحديث هو السبب.',
  notEnough: 'المقارنة تحتاج أيامًا من النوعين على مدى أسبوعين على الأقل. أيامك كما هي، ولا شيء مطلوب منك.',
  how: 'كيف عرفنا هذا؟',
  rule: 'القاعدة: يُعدّ اليوم «بعد خلاصة مباشرة» إذا حفظت خلاصة في اليوم السابق له بالتقويم. يُحسب كل يوم مرة واحدة بأفضل إجابة فيه؛ «جزئيًا» ليست «عملتها»؛ والأيام بلا إجابة لا تُحسب.',
  period: 'الأيام المقروءة: {a} – {b}.',
  afterHead: 'بعد خلاصة مباشرة', otherHead: 'باقي الأيام', keptOn: 'خلاصة حُفظت يوم {d}',
  leftOut: 'أيام لم تُحسب: {n} — لأن يوم حفظ خلاصة أقدم غير معروف.',
  review: 'تُحسب من جديد في كل زيارة.',
  answer: { DONE: 'عملتها', PARTLY: 'جزئيًا', NOT_YET: 'ليس بعد' },
  meTitle: 'أنماط في أيامك',
  meDesc: 'يقارن Life الأيام التي تلي حفظ خلاصة مباشرة بباقي أيامك: في كم يومًا منها عملت خطوتك. تُحسب على هاتفك في كل مرة ولا يُحفظ شيء. مغلقة حتى تفتحها أنت، وLife يعمل كما هو بدونها.',
  needsJourney: 'تعمل فقط ما دامت «{k}» مفعّلة.',
};

const es: PatternsCopy = {
  title: 'Observado en tus días', preliminary: 'Primera observación',
  after: 'Días justo después de guardar un resumen: {n}. Hiciste tu paso en {d} de ellos.',
  other: 'Tus otros días: {n}. Hiciste tu paso en {d} de ellos.',
  caution: 'Solo una comparación de tus días: no dice que la conversación sea la razón.',
  notEnough: 'La comparación necesita días de ambos tipos durante al menos dos semanas. Tus días están bien como están; no se te pide nada.',
  how: '¿Cómo lo sabemos?',
  rule: 'La regla: un día cuenta como «justo después» si guardaste un resumen el día anterior del calendario. Cada día cuenta una vez, con su mejor respuesta; «en parte» no es «lo hice»; los días sin respuesta no cuentan.',
  period: 'Días leídos: {a} – {b}.',
  afterHead: 'Justo después de un resumen', otherHead: 'Otros días', keptOn: 'Resumen guardado el {d}',
  leftOut: 'Días no contados: {n} — no se sabe qué día se guardó un resumen anterior.',
  review: 'Se calcula de nuevo en cada visita.',
  answer: { DONE: 'lo hice', PARTLY: 'en parte', NOT_YET: 'todavía no' },
  meTitle: 'Patrones en tus días',
  meDesc: 'Life compara los días justo después de guardar un resumen con tus otros días: en cuántos hiciste tu paso. Se calcula en tu teléfono cada vez y no se guarda nada. Desactivado hasta que lo actives; Life funciona igual sin ello.',
  needsJourney: 'Solo funciona mientras «{k}» esté activado.',
};

const fr: PatternsCopy = {
  title: 'Remarqué dans vos jours', preliminary: 'Première observation',
  after: 'Jours juste après avoir gardé un résumé : {n}. Vous avez fait votre pas sur {d} d’entre eux.',
  other: 'Vos autres jours : {n}. Vous avez fait votre pas sur {d} d’entre eux.',
  caution: 'Une comparaison de vos jours seulement : elle ne dit pas que la conversation en est la raison.',
  notEnough: 'La comparaison demande des jours des deux sortes sur au moins deux semaines. Vos jours sont très bien comme ils sont ; rien ne vous est demandé.',
  how: 'Comment le savons-nous ?',
  rule: 'La règle : un jour compte comme « juste après » si vous avez gardé un résumé la veille au calendrier. Chaque jour compte une fois, avec sa meilleure réponse ; « en partie » n’est pas « fait » ; les jours sans réponse ne comptent pas.',
  period: 'Jours lus : {a} – {b}.',
  afterHead: 'Juste après un résumé', otherHead: 'Autres jours', keptOn: 'Résumé gardé le {d}',
  leftOut: 'Jours non comptés : {n} — le jour où un résumé plus ancien a été gardé n’est pas connu.',
  review: 'Recalculé à chaque visite.',
  answer: { DONE: 'fait', PARTLY: 'en partie', NOT_YET: 'pas encore' },
  meTitle: 'Tendances dans vos jours',
  meDesc: 'Life compare les jours juste après avoir gardé un résumé à vos autres jours : sur combien vous avez fait votre pas. C’est calculé sur votre téléphone à chaque fois et rien n’est enregistré. Désactivé jusqu’à ce que vous l’activiez ; Life fonctionne pareil sans.',
  needsJourney: 'Ne fonctionne que tant que « {k} » est activé.',
};

const pt: PatternsCopy = {
  title: 'Observado nos seus dias', preliminary: 'Primeira observação',
  after: 'Dias logo depois de guardar um resumo: {n}. Você fez seu passo em {d} deles.',
  other: 'Seus outros dias: {n}. Você fez seu passo em {d} deles.',
  caution: 'Só uma comparação dos seus dias — não diz que a conversa é a razão.',
  notEnough: 'A comparação precisa de dias dos dois tipos ao longo de pelo menos duas semanas. Seus dias estão bem como estão; nada é pedido a você.',
  how: 'Como sabemos disso?',
  rule: 'A regra: um dia conta como «logo depois» se você guardou um resumo no dia anterior do calendário. Cada dia conta uma vez, com sua melhor resposta; «em parte» não é «fiz»; dias sem resposta não contam.',
  period: 'Dias lidos: {a} – {b}.',
  afterHead: 'Logo depois de um resumo', otherHead: 'Outros dias', keptOn: 'Resumo guardado em {d}',
  leftOut: 'Dias não contados: {n} — o dia em que um resumo mais antigo foi guardado não é conhecido.',
  review: 'Calculado de novo a cada visita.',
  answer: { DONE: 'fiz', PARTLY: 'em parte', NOT_YET: 'ainda não' },
  meTitle: 'Padrões nos seus dias',
  meDesc: 'O Life compara os dias logo depois de você guardar um resumo com seus outros dias: em quantos você fez seu passo. É calculado no seu telefone a cada vez e nada é guardado. Desligado até você ligar; o Life funciona igual sem isso.',
  needsJourney: 'Só funciona enquanto «{k}» estiver ligado.',
};

const tr: PatternsCopy = {
  title: 'Günlerinde fark edilen', preliminary: 'İlk gözlem',
  after: 'Bir özet kaydettikten hemen sonraki günler: {n}. Bunların {d} tanesinde adımını attın.',
  other: 'Diğer günlerin: {n}. Bunların {d} tanesinde adımını attın.',
  caution: 'Yalnızca günlerinin bir karşılaştırması — sebebin konuşma olduğunu söylemez.',
  notEnough: 'Karşılaştırma, en az iki hafta boyunca her iki türden de gün ister. Günlerin olduğu gibi iyi; senden bir şey istenmiyor.',
  how: 'Bunu nereden biliyoruz?',
  rule: 'Kural: Bir gün, takvimde bir önceki gün özet kaydettiysen «hemen sonra» sayılır. Her gün bir kez, en iyi cevabıyla sayılır; «kısmen» «yaptım» değildir; cevapsız günler sayılmaz.',
  period: 'Okunan günler: {a} – {b}.',
  afterHead: 'Bir özetten hemen sonra', otherHead: 'Diğer günler', keptOn: '{d} tarihinde kaydedilen özet',
  leftOut: 'Sayılmayan günler: {n} — daha eski bir özetin hangi gün kaydedildiği bilinmiyor.',
  review: 'Her ziyarette yeniden hesaplanır.',
  answer: { DONE: 'yaptım', PARTLY: 'kısmen', NOT_YET: 'henüz değil' },
  meTitle: 'Günlerindeki örüntüler',
  meDesc: 'Life, bir özet kaydettikten hemen sonraki günleri diğer günlerinle karşılaştırır: kaçında adımını attığını. Her seferinde telefonunda hesaplanır ve hiçbir şey saklanmaz. Sen açana kadar kapalıdır; Life onsuz da aynı çalışır.',
  needsJourney: 'Yalnızca «{k}» açıkken çalışır.',
};

const ru: PatternsCopy = {
  title: 'Замечено в ваших днях', preliminary: 'Первое наблюдение',
  after: 'Дни сразу после сохранённого итога — всего: {n}. Шаг сделан в {d} из них.',
  other: 'Остальные ваши дни — всего: {n}. Шаг сделан в {d} из них.',
  caution: 'Это лишь сравнение ваших дней — оно не говорит, что причина в разговоре.',
  notEnough: 'Для сравнения нужны дни обоих видов как минимум за две недели. С вашими днями всё в порядке; от вас ничего не требуется.',
  how: 'Откуда мы это знаем?',
  rule: 'Правило: день считается «сразу после», если накануне по календарю вы сохранили итог. Каждый день считается один раз, по лучшему ответу; «частично» — не «сделано»; дни без ответа не считаются.',
  period: 'Прочитанные дни: {a} – {b}.',
  afterHead: 'Сразу после итога', otherHead: 'Остальные дни', keptOn: 'Итог сохранён {d}',
  leftOut: 'Не учтено дней — всего: {n}: неизвестно, в какой день был сохранён более ранний итог.',
  review: 'Пересчитывается при каждом посещении.',
  answer: { DONE: 'сделано', PARTLY: 'частично', NOT_YET: 'ещё нет' },
  meTitle: 'Закономерности в ваших днях',
  meDesc: 'Life сравнивает дни сразу после сохранённого итога с остальными днями: в скольких из них вы сделали шаг. Это считается на вашем телефоне каждый раз, и ничего не сохраняется. Выключено, пока вы не включите; без этого Life работает так же.',
  needsJourney: 'Работает, только пока включено «{k}».',
};

const hi: PatternsCopy = {
  title: 'आपके दिनों में दिखा', preliminary: 'पहला अवलोकन',
  after: 'सारांश सहेजने के ठीक बाद के दिन: {n}। इनमें से {d} में आपने अपना कदम उठाया।',
  other: 'आपके बाकी दिन: {n}। इनमें से {d} में आपने अपना कदम उठाया।',
  caution: 'यह सिर्फ़ आपके दिनों की तुलना है — यह नहीं कहती कि बातचीत ही कारण है।',
  notEnough: 'तुलना के लिए कम से कम दो हफ़्तों में दोनों तरह के दिन चाहिए। आपके दिन जैसे हैं ठीक हैं; आपसे कुछ नहीं माँगा जा रहा।',
  how: 'हमें यह कैसे पता है?',
  rule: 'नियम: कोई दिन «ठीक बाद» गिना जाता है अगर उससे पिछले कैलेंडर दिन आपने सारांश सहेजा हो। हर दिन एक बार, उसके सबसे अच्छे जवाब के साथ गिना जाता है; «आंशिक» «कर लिया» नहीं है; बिना जवाब वाले दिन नहीं गिने जाते।',
  period: 'पढ़े गए दिन: {a} – {b}।',
  afterHead: 'सारांश के ठीक बाद', otherHead: 'बाकी दिन', keptOn: '{d} को सहेजा गया सारांश',
  leftOut: 'न गिने गए दिन: {n} — किसी पुराने सारांश को किस दिन सहेजा गया, यह पता नहीं।',
  review: 'हर बार आने पर फिर से गिना जाता है।',
  answer: { DONE: 'कर लिया', PARTLY: 'आंशिक', NOT_YET: 'अभी नहीं' },
  meTitle: 'आपके दिनों में पैटर्न',
  meDesc: 'Life सारांश सहेजने के ठीक बाद के दिनों की तुलना आपके बाकी दिनों से करता है: कितने दिनों में आपने अपना कदम उठाया। यह हर बार आपके फ़ोन पर गिना जाता है और कुछ भी सहेजा नहीं जाता। जब तक आप चालू न करें, बंद रहता है; इसके बिना भी Life वैसे ही चलता है।',
  needsJourney: 'यह तभी काम करता है जब «{k}» चालू हो।',
};

const id: PatternsCopy = {
  title: 'Terlihat di hari-harimu', preliminary: 'Pengamatan pertama',
  after: 'Hari tepat setelah kamu menyimpan ringkasan: {n}. Kamu melakukan langkahmu pada {d} di antaranya.',
  other: 'Hari-harimu yang lain: {n}. Kamu melakukan langkahmu pada {d} di antaranya.',
  caution: 'Hanya perbandingan hari-harimu — tidak mengatakan bahwa percakapan adalah alasannya.',
  notEnough: 'Perbandingan ini butuh hari dari kedua jenis selama setidaknya dua minggu. Hari-harimu baik-baik saja; tidak ada yang diminta darimu.',
  how: 'Bagaimana kami tahu?',
  rule: 'Aturannya: sebuah hari dihitung «tepat setelah» jika kamu menyimpan ringkasan pada hari kalender sebelumnya. Setiap hari dihitung sekali, dengan jawaban terbaiknya; «sebagian» bukan «sudah»; hari tanpa jawaban tidak dihitung.',
  period: 'Hari yang dibaca: {a} – {b}.',
  afterHead: 'Tepat setelah ringkasan', otherHead: 'Hari lain', keptOn: 'Ringkasan disimpan pada {d}',
  leftOut: 'Hari yang tidak dihitung: {n} — tanggal penyimpanan ringkasan yang lebih lama tidak diketahui.',
  review: 'Dihitung ulang setiap kali dibuka.',
  answer: { DONE: 'sudah', PARTLY: 'sebagian', NOT_YET: 'belum' },
  meTitle: 'Pola di hari-harimu',
  meDesc: 'Life membandingkan hari tepat setelah kamu menyimpan ringkasan dengan hari-harimu yang lain: pada berapa hari kamu melakukan langkahmu. Dihitung di ponselmu setiap kali dan tidak ada yang disimpan. Mati sampai kamu menyalakannya; Life tetap berjalan sama tanpanya.',
  needsJourney: 'Ini hanya berfungsi selama «{k}» aktif.',
};

const vi: PatternsCopy = {
  title: 'Nhận thấy trong những ngày của bạn', preliminary: 'Quan sát đầu tiên',
  after: 'Những ngày ngay sau khi bạn lưu bản tóm tắt: {n}. Bạn đã làm bước của mình vào {d} ngày trong số đó.',
  other: 'Những ngày khác của bạn: {n}. Bạn đã làm bước của mình vào {d} ngày trong số đó.',
  caution: 'Chỉ là so sánh những ngày của bạn — không nói rằng cuộc trò chuyện là lý do.',
  notEnough: 'Phép so sánh cần những ngày thuộc cả hai loại trong ít nhất hai tuần. Những ngày của bạn vẫn ổn; bạn không cần làm gì.',
  how: 'Làm sao chúng tôi biết?',
  rule: 'Quy tắc: một ngày được tính là «ngay sau» nếu bạn lưu bản tóm tắt vào ngày lịch trước đó. Mỗi ngày tính một lần, theo câu trả lời tốt nhất; «một phần» không phải «đã làm»; ngày không có câu trả lời không được tính.',
  period: 'Những ngày đã đọc: {a} – {b}.',
  afterHead: 'Ngay sau một bản tóm tắt', otherHead: 'Những ngày khác', keptOn: 'Bản tóm tắt lưu ngày {d}',
  leftOut: 'Số ngày không được tính: {n} — không rõ ngày một bản tóm tắt cũ hơn được lưu.',
  review: 'Được tính lại mỗi lần bạn mở.',
  answer: { DONE: 'đã làm', PARTLY: 'một phần', NOT_YET: 'chưa' },
  meTitle: 'Khuôn mẫu trong những ngày của bạn',
  meDesc: 'Life so sánh những ngày ngay sau khi bạn lưu bản tóm tắt với những ngày khác: bạn đã làm bước của mình vào bao nhiêu ngày. Việc tính diễn ra trên điện thoại của bạn mỗi lần và không lưu gì. Tắt cho đến khi bạn bật; Life vẫn hoạt động như cũ khi không có nó.',
  needsJourney: 'Chỉ hoạt động khi «{k}» đang bật.',
};

const ko: PatternsCopy = {
  title: '당신의 날들에서 본 것', preliminary: '첫 관찰',
  after: '요약을 저장한 바로 다음 날: {n}. 그중 {d}일에 걸음을 실천했어요.',
  other: '나머지 날: {n}. 그중 {d}일에 걸음을 실천했어요.',
  caution: '당신의 날들끼리의 비교일 뿐이에요 — 대화가 이유라고 말하지 않아요.',
  notEnough: '비교하려면 적어도 두 주 동안 두 종류의 날이 모두 필요해요. 당신의 날들은 지금 그대로 괜찮아요. 요구되는 것은 없어요.',
  how: '어떻게 알았나요?',
  rule: '규칙: 달력상 전날에 요약을 저장했다면 그날은 «바로 다음 날»로 셉니다. 각 날은 가장 좋은 답으로 한 번만 셉니다. «일부»는 «했어요»가 아니며, 답이 없는 날은 세지 않습니다.',
  period: '읽은 날: {a} – {b}.',
  afterHead: '요약 바로 다음 날', otherHead: '나머지 날', keptOn: '{d}에 저장한 요약',
  leftOut: '세지 않은 날: {n} — 이전 요약을 저장한 날을 알 수 없어요.',
  review: '열 때마다 다시 계산돼요.',
  answer: { DONE: '했어요', PARTLY: '일부', NOT_YET: '아직' },
  meTitle: '당신의 날들 속 패턴',
  meDesc: 'Life는 요약을 저장한 바로 다음 날과 나머지 날을 비교해요: 며칠에 걸음을 실천했는지. 매번 휴대폰에서 계산되고 아무것도 저장되지 않아요. 켜기 전까지는 꺼져 있고, 없어도 Life는 똑같이 작동해요.',
  needsJourney: '«{k}»이(가) 켜져 있을 때만 작동해요.',
};

const zh: PatternsCopy = {
  title: '在你的日子里注意到', preliminary: '初步观察',
  after: '保存总结后的第二天：{n}。其中 {d} 天你完成了你的一步。',
  other: '你的其他日子：{n}。其中 {d} 天你完成了你的一步。',
  caution: '这只是你自己日子之间的比较——并不说明对话就是原因。',
  notEnough: '比较需要在至少两周内有两类日子。你的日子现在这样就很好；不需要你做什么。',
  how: '我们怎么知道的？',
  rule: '规则：如果你在日历上的前一天保存了总结，这一天就算作「紧接着之后」。每天只按最好的回答算一次；「部分」不算「做到了」；没有回答的日子不计。',
  period: '读取的日子：{a} – {b}。',
  afterHead: '总结后的第二天', otherHead: '其他日子', keptOn: '{d} 保存的总结',
  leftOut: '未计入的日子：{n}——不知道较早的一份总结是哪天保存的。',
  review: '每次打开都会重新计算。',
  answer: { DONE: '做到了', PARTLY: '部分', NOT_YET: '还没有' },
  meTitle: '你日子里的规律',
  meDesc: 'Life 会把你保存总结后第二天与其他日子作比较：你在多少天里完成了你的一步。每次都在你的手机上计算，什么也不保存。在你打开之前是关闭的；没有它，Life 也照常运行。',
  needsJourney: '只有在「{k}」开启时才有效。',
};

const COPY: Partial<Record<Locale, PatternsCopy>> = { en, ar, es, fr, pt, tr, ru, hi, id, vi, ko, zh };
export const patternsCopy = (locale: Locale): PatternsCopy => COPY[locale] ?? en;
/** For tests: every language that has its own words. */
export const PATTERNS_COPY_LOCALES = Object.keys(COPY) as Locale[];
