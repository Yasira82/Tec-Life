// The words of B2 — «your words return» (docs/B2_WORDS_RETURN_DESIGN.md §4), in all twelve languages. A missing
// language falls back to English. The six kinds reuse B1's names (memory-copy `kind`), so a kind is called the
// same in «My mirror», in Me and on Today. `{n}` is a number, `{d}` a date. The person's sentence itself is
// never in here: it is shown exactly as they wrote it.
import type { Locale } from '@/lib/i18n/locales';
import { memoryCopy } from './memory-copy';
import type { MemoryKind as WordsKind } from '@/lib-client/life/words';

export interface WordsCopy {
  title: string; desc: string;
  /** `{k}` = the JOURNEY switch's own name, from me-copy — so it is never named differently here. */
  needsJourney: string;
  choose: string; noneChosen: string; changesNow: string;
  offConfirm: string; offDo: string; offKeep: string;
  hidden: string; resetAll: string; resetConfirm: string; resetDo: string; cancel: string; resetFailed: string;
  todayTitle: string; from: string; ask: string; still: string; noLonger: string; hide: string; noted: string; failed: string;
}

const en: WordsCopy = {
  title: 'Your words return',
  desc: 'When you are stuck on your step, Life shows you one sentence you wrote yourself, from the same summary, exactly as you wrote it. Off until you turn it on.',
  needsJourney: 'This works only while «{k}» is on.',
  choose: 'Which of your sentences may come back?', noneChosen: 'Nothing comes back until you choose at least one.',
  changesNow: 'A change here takes effect immediately.',
  offConfirm: 'Turn it off? Your choices and the sentences you hid are removed. Your summaries stay.',
  offDo: 'Turn off', offKeep: 'Keep it on',
  hidden: 'Hidden or «no longer useful»: {n}', resetAll: 'Show them all again',
  resetConfirm: 'These sentences, of the kinds you chose, may come back. Your choices and your consent stay as they are.',
  resetDo: 'Show them again', cancel: 'Cancel', resetFailed: 'Could not show them again. Nothing was changed.',
  todayTitle: 'Your words', from: 'From your summary of {d}', ask: 'Still useful?',
  still: 'Still useful', noLonger: 'No longer useful', hide: 'Don’t show this again', noted: 'Noted.', failed: 'Couldn’t save. Try again.',
};

const ar: WordsCopy = {
  title: 'كلامك يرجع لك',
  desc: 'حين تتعثر في خطوتك، يعرض لك Life جملة واحدة كتبتها أنت، من نفس الملخص، كما كتبتها بالضبط. مغلقة حتى تفتحها أنت.',
  needsJourney: 'تعمل فقط ما دامت «{k}» مفعّلة.',
  choose: 'أي جملك يمكن أن ترجع؟', noneChosen: 'لا يرجع شيء حتى تختار نوعًا واحدًا على الأقل.',
  changesNow: 'أي تغيير هنا يُطبَّق فورًا.',
  offConfirm: 'إغلاقها؟ تُحذف اختياراتك والجمل التي أخفيتها. ملخصاتك تبقى.',
  offDo: 'أغلقها', offKeep: 'اتركها مفتوحة',
  hidden: 'مخفية أو «لم تعد مفيدة»: {n}', resetAll: 'أرجِعها كلها',
  resetConfirm: 'هذه الجمل، من الأنواع التي اخترتها، قد تظهر مرة أخرى. اختياراتك وموافقتك تبقى كما هي.',
  resetDo: 'أرجِعها', cancel: 'إلغاء', resetFailed: 'تعذّر إرجاعها. لم يتغير شيء.',
  todayTitle: 'كلامك', from: 'من ملخصك بتاريخ {d}', ask: 'هل ما زالت مفيدة؟',
  still: 'ما زالت مفيدة', noLonger: 'لم تعد مفيدة', hide: 'لا تعرضها مرة أخرى', noted: 'تم.', failed: 'تعذّر الحفظ. حاول مرة أخرى.',
};

const es: WordsCopy = {
  title: 'Tus palabras vuelven',
  desc: 'Cuando te atascas en tu paso, Life te muestra una frase que escribiste tú, del mismo resumen, tal como la escribiste. Desactivado hasta que lo actives.',
  needsJourney: 'Solo funciona mientras «{k}» está activado.',
  choose: '¿Cuáles de tus frases pueden volver?', noneChosen: 'No vuelve nada hasta que elijas al menos una.',
  changesNow: 'Un cambio aquí se aplica al instante.',
  offConfirm: '¿Desactivarlo? Se borran tus elecciones y las frases que ocultaste. Tus resúmenes se quedan.',
  offDo: 'Desactivar', offKeep: 'Mantenerlo',
  hidden: 'Ocultas o «ya no útiles»: {n}', resetAll: 'Volver a mostrarlas todas',
  resetConfirm: 'Estas frases, de los tipos que elegiste, pueden volver a aparecer. Tus elecciones y tu consentimiento no cambian.',
  resetDo: 'Volver a mostrarlas', cancel: 'Cancelar', resetFailed: 'No se pudieron volver a mostrar. No se cambió nada.',
  todayTitle: 'Tus palabras', from: 'De tu resumen del {d}', ask: '¿Sigue siendo útil?',
  still: 'Sigue siendo útil', noLonger: 'Ya no es útil', hide: 'No volver a mostrar', noted: 'Anotado.', failed: 'No se pudo guardar. Inténtalo de nuevo.',
};

const fr: WordsCopy = {
  title: 'Tes mots reviennent',
  desc: 'Quand tu bloques sur ton étape, Life te montre une phrase que tu as écrite toi-même, tirée du même résumé, telle que tu l’as écrite. Désactivé tant que tu ne l’actives pas.',
  needsJourney: 'Fonctionne seulement si «{k}» est activé.',
  choose: 'Lesquelles de tes phrases peuvent revenir ?', noneChosen: 'Rien ne revient tant que tu n’en choisis pas au moins une.',
  changesNow: 'Un changement ici s’applique tout de suite.',
  offConfirm: 'Le désactiver ? Tes choix et les phrases masquées sont supprimés. Tes résumés restent.',
  offDo: 'Désactiver', offKeep: 'Le garder',
  hidden: 'Masquées ou « plus utiles » : {n}', resetAll: 'Tout réafficher',
  resetConfirm: 'Ces phrases, des types que tu as choisis, peuvent réapparaître. Tes choix et ton consentement ne changent pas.',
  resetDo: 'Les réafficher', cancel: 'Annuler', resetFailed: 'Impossible de les réafficher. Rien n’a changé.',
  todayTitle: 'Tes mots', from: 'De ton résumé du {d}', ask: 'Toujours utile ?',
  still: 'Toujours utile', noLonger: 'Plus utile', hide: 'Ne plus afficher', noted: 'Noté.', failed: 'Échec de l’enregistrement. Réessaie.',
};

const pt: WordsCopy = {
  title: 'Suas palavras voltam',
  desc: 'Quando você trava no seu passo, o Life mostra uma frase que você mesmo escreveu, do mesmo resumo, exatamente como escreveu. Desligado até você ligar.',
  needsJourney: 'Só funciona enquanto «{k}» estiver ligado.',
  choose: 'Quais das suas frases podem voltar?', noneChosen: 'Nada volta até você escolher pelo menos uma.',
  changesNow: 'Uma mudança aqui vale na hora.',
  offConfirm: 'Desligar? Suas escolhas e as frases que você ocultou são apagadas. Seus resumos ficam.',
  offDo: 'Desligar', offKeep: 'Manter ligado',
  hidden: 'Ocultas ou «não é mais útil»: {n}', resetAll: 'Mostrar todas de novo',
  resetConfirm: 'Essas frases, dos tipos que você escolheu, podem voltar a aparecer. Suas escolhas e seu consentimento continuam iguais.',
  resetDo: 'Mostrar de novo', cancel: 'Cancelar', resetFailed: 'Não foi possível mostrar de novo. Nada mudou.',
  todayTitle: 'Suas palavras', from: 'Do seu resumo de {d}', ask: 'Ainda é útil?',
  still: 'Ainda é útil', noLonger: 'Não é mais útil', hide: 'Não mostrar de novo', noted: 'Anotado.', failed: 'Não foi possível salvar. Tente de novo.',
};

const tr: WordsCopy = {
  title: 'Sözlerin geri gelir',
  desc: 'Adımında takıldığında Life, aynı özetten, kendi yazdığın bir cümleyi tam yazdığın gibi gösterir. Sen açana kadar kapalıdır.',
  needsJourney: 'Yalnızca «{k}» açıkken çalışır.',
  choose: 'Hangi cümlelerin geri gelebilir?', noneChosen: 'En az birini seçene kadar hiçbir şey geri gelmez.',
  changesNow: 'Buradaki bir değişiklik hemen geçerli olur.',
  offConfirm: 'Kapatılsın mı? Seçimlerin ve gizlediğin cümleler silinir. Özetlerin kalır.',
  offDo: 'Kapat', offKeep: 'Açık kalsın',
  hidden: 'Gizlenen veya «artık yararlı değil»: {n}', resetAll: 'Hepsini yeniden göster',
  resetConfirm: 'Seçtiğin türlerdeki bu cümleler yeniden görünebilir. Seçimlerin ve onayın aynı kalır.',
  resetDo: 'Yeniden göster', cancel: 'İptal', resetFailed: 'Yeniden gösterilemedi. Hiçbir şey değişmedi.',
  todayTitle: 'Sözlerin', from: '{d} tarihli özetinden', ask: 'Hâlâ yararlı mı?',
  still: 'Hâlâ yararlı', noLonger: 'Artık yararlı değil', hide: 'Bunu bir daha gösterme', noted: 'Not edildi.', failed: 'Kaydedilemedi. Tekrar dene.',
};

const ru: WordsCopy = {
  title: 'Твои слова возвращаются',
  desc: 'Когда ты застреваешь на своём шаге, Life показывает одну фразу, которую ты написал сам, из того же итога, точно так, как ты её написал. Выключено, пока ты не включишь.',
  needsJourney: 'Работает, только пока включено «{k}».',
  choose: 'Какие из твоих фраз могут возвращаться?', noneChosen: 'Ничего не вернётся, пока ты не выберешь хотя бы одну.',
  changesNow: 'Изменение здесь действует сразу.',
  offConfirm: 'Выключить? Твой выбор и скрытые фразы удаляются. Итоги остаются.',
  offDo: 'Выключить', offKeep: 'Оставить',
  hidden: 'Скрыто или «больше не полезно»: {n}', resetAll: 'Показать всё снова',
  resetConfirm: 'Эти фразы выбранных тобой видов могут снова появиться. Твой выбор и согласие не меняются.',
  resetDo: 'Показать снова', cancel: 'Отмена', resetFailed: 'Не удалось показать снова. Ничего не изменилось.',
  todayTitle: 'Твои слова', from: 'Из твоего итога от {d}', ask: 'Всё ещё полезно?',
  still: 'Всё ещё полезно', noLonger: 'Больше не полезно', hide: 'Больше не показывать', noted: 'Отмечено.', failed: 'Не удалось сохранить. Попробуй ещё раз.',
};

const hi: WordsCopy = {
  title: 'आपके शब्द लौटते हैं',
  desc: 'जब आप अपने कदम पर अटकते हैं, Life आपको उसी सारांश से आपका ही लिखा एक वाक्य, ठीक वैसा ही दिखाता है। जब तक आप चालू न करें, बंद रहता है।',
  needsJourney: 'यह तभी काम करता है जब «{k}» चालू हो।',
  choose: 'आपके कौन से वाक्य लौट सकते हैं?', noneChosen: 'जब तक आप कम से कम एक न चुनें, कुछ नहीं लौटेगा।',
  changesNow: 'यहाँ किया गया बदलाव तुरंत लागू होता है।',
  offConfirm: 'बंद करें? आपकी पसंद और छिपाए गए वाक्य हटा दिए जाते हैं। आपके सारांश बने रहते हैं।',
  offDo: 'बंद करें', offKeep: 'चालू रखें',
  hidden: 'छिपाए गए या «अब उपयोगी नहीं»: {n}', resetAll: 'सब फिर से दिखाएँ',
  resetConfirm: 'आपके चुने प्रकारों के ये वाक्य फिर दिख सकते हैं। आपकी पसंद और सहमति वैसी ही रहती हैं।',
  resetDo: 'फिर दिखाएँ', cancel: 'रद्द करें', resetFailed: 'फिर से नहीं दिखा सके। कुछ नहीं बदला।',
  todayTitle: 'आपके शब्द', from: '{d} के आपके सारांश से', ask: 'क्या अब भी उपयोगी है?',
  still: 'अब भी उपयोगी', noLonger: 'अब उपयोगी नहीं', hide: 'इसे फिर न दिखाएँ', noted: 'नोट किया।', failed: 'सहेजा नहीं जा सका। फिर कोशिश करें।',
};

const id: WordsCopy = {
  title: 'Kata-katamu kembali',
  desc: 'Saat kamu macet di langkahmu, Life menampilkan satu kalimat yang kamu tulis sendiri, dari ringkasan yang sama, persis seperti yang kamu tulis. Mati sampai kamu menyalakannya.',
  needsJourney: 'Hanya berfungsi selama «{k}» menyala.',
  choose: 'Kalimatmu yang mana boleh kembali?', noneChosen: 'Tidak ada yang kembali sampai kamu memilih setidaknya satu.',
  changesNow: 'Perubahan di sini langsung berlaku.',
  offConfirm: 'Matikan? Pilihanmu dan kalimat yang kamu sembunyikan dihapus. Ringkasanmu tetap ada.',
  offDo: 'Matikan', offKeep: 'Biarkan menyala',
  hidden: 'Disembunyikan atau «tidak berguna lagi»: {n}', resetAll: 'Tampilkan semua lagi',
  resetConfirm: 'Kalimat-kalimat ini, dari jenis yang kamu pilih, bisa muncul lagi. Pilihan dan persetujuanmu tetap sama.',
  resetDo: 'Tampilkan lagi', cancel: 'Batal', resetFailed: 'Gagal menampilkan lagi. Tidak ada yang berubah.',
  todayTitle: 'Kata-katamu', from: 'Dari ringkasanmu tanggal {d}', ask: 'Masih berguna?',
  still: 'Masih berguna', noLonger: 'Tidak berguna lagi', hide: 'Jangan tampilkan lagi', noted: 'Dicatat.', failed: 'Gagal menyimpan. Coba lagi.',
};

const vi: WordsCopy = {
  title: 'Lời của bạn quay lại',
  desc: 'Khi bạn bị kẹt ở bước của mình, Life cho bạn xem một câu chính bạn đã viết, từ cùng bản tóm tắt, đúng như bạn đã viết. Tắt cho đến khi bạn bật.',
  needsJourney: 'Chỉ hoạt động khi «{k}» đang bật.',
  choose: 'Những câu nào của bạn được phép quay lại?', noneChosen: 'Không có gì quay lại cho đến khi bạn chọn ít nhất một.',
  changesNow: 'Thay đổi ở đây có hiệu lực ngay.',
  offConfirm: 'Tắt? Lựa chọn của bạn và các câu bạn đã ẩn sẽ bị xóa. Các bản tóm tắt vẫn còn.',
  offDo: 'Tắt', offKeep: 'Giữ bật',
  hidden: 'Đã ẩn hoặc «không còn hữu ích»: {n}', resetAll: 'Hiện lại tất cả',
  resetConfirm: 'Những câu này, thuộc các loại bạn đã chọn, có thể xuất hiện lại. Lựa chọn và sự đồng ý của bạn vẫn giữ nguyên.',
  resetDo: 'Hiện lại', cancel: 'Hủy', resetFailed: 'Không thể hiện lại. Không có gì thay đổi.',
  todayTitle: 'Lời của bạn', from: 'Từ bản tóm tắt ngày {d}', ask: 'Vẫn còn hữu ích?',
  still: 'Vẫn hữu ích', noLonger: 'Không còn hữu ích', hide: 'Đừng hiện lại', noted: 'Đã ghi nhận.', failed: 'Không lưu được. Hãy thử lại.',
};

const ko: WordsCopy = {
  title: '당신의 말이 돌아옵니다',
  desc: '단계에서 막혔을 때, Life가 같은 요약에서 당신이 직접 쓴 문장 하나를 쓴 그대로 보여 줍니다. 직접 켜기 전까지는 꺼져 있습니다.',
  needsJourney: '«{k}»이 켜져 있을 때만 작동합니다.',
  choose: '어떤 문장이 돌아와도 될까요?', noneChosen: '하나 이상 고르기 전에는 아무것도 돌아오지 않습니다.',
  changesNow: '여기서 바꾼 내용은 바로 적용됩니다.',
  offConfirm: '끌까요? 선택한 항목과 숨긴 문장이 삭제됩니다. 요약은 남습니다.',
  offDo: '끄기', offKeep: '켜 두기',
  hidden: '숨김 또는 «더 이상 도움 안 됨»: {n}', resetAll: '모두 다시 보기',
  resetConfirm: '고른 종류의 이 문장들이 다시 나타날 수 있습니다. 선택과 동의는 그대로입니다.',
  resetDo: '다시 보기', cancel: '취소', resetFailed: '다시 보여 줄 수 없었습니다. 아무것도 바뀌지 않았습니다.',
  todayTitle: '당신의 말', from: '{d} 요약에서', ask: '아직 도움이 되나요?',
  still: '아직 도움 됨', noLonger: '더 이상 도움 안 됨', hide: '다시 보지 않기', noted: '기록했어요.', failed: '저장하지 못했습니다. 다시 시도하세요.',
};

const zh: WordsCopy = {
  title: '你的话会回来',
  desc: '当你在自己的步骤上卡住时，Life 会从同一份总结里，原样给你看一句你自己写下的话。在你打开之前一直关闭。',
  needsJourney: '只有在«{k}»开启时才有效。',
  choose: '你的哪些句子可以回来？', noneChosen: '在你至少选择一种之前，什么都不会回来。',
  changesNow: '这里的更改会立即生效。',
  offConfirm: '要关闭吗？你的选择和隐藏的句子会被删除。你的总结会保留。',
  offDo: '关闭', offKeep: '保持开启',
  hidden: '已隐藏或「不再有用」：{n}', resetAll: '全部重新显示',
  resetConfirm: '你所选类型的这些句子可能会再次出现。你的选择和同意保持不变。',
  resetDo: '重新显示', cancel: '取消', resetFailed: '无法重新显示。没有任何更改。',
  todayTitle: '你的话', from: '来自你 {d} 的总结', ask: '仍然有用吗？',
  still: '仍然有用', noLonger: '不再有用', hide: '不再显示', noted: '已记下。', failed: '保存失败，请重试。',
};

const COPY: Partial<Record<Locale, WordsCopy>> = { en, ar, es, fr, pt, tr, ru, hi, id, vi, ko, zh };
export const wordsCopy = (locale: Locale): WordsCopy => COPY[locale] ?? en;
/** For tests: every language that has its own words. */
export const WORDS_COPY_LOCALES = Object.keys(COPY) as Locale[];

/** A kind's name — B1's, so it reads the same in «My mirror», in Me and on Today. */
export function kindName(locale: Locale, kind: WordsKind): string {
  const k = memoryCopy(locale).kind;
  return { HELPED: k.helped, TRIED: k.tried, TRIGGERS: k.obstacle, REASON: k.reason, PRACTICE: k.practice, WORDS: k.words }[kind];
}
