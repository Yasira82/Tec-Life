// The words of the redesign's cash flow (A2 — «My mirror › Month»; KB plan §4 A2), in all twelve languages.
// `{month}` is a month's name, `{n}` an amount of π, `{app}` an app's name. A missing language falls back to
// English. The net is said in words («out is more than in by 3π»), never by a colour or a minus sign alone.
import type { Locale } from '@/lib/i18n/locales';

export interface CashflowCopy {
  heading: string;
  /** The month here is the calendar month — not the mirror's last 30 days. */
  calendar: string;
  inLabel: string; outLabel: string;
  inHint: string; outHint: string;
  /** A side with more rows than one read holds, and a side that could not be read. */
  partial: string; unknown: string;
  /** Why a partial side is not shown, and that reading again will not change it. */
  partialWhy: string;
  moreIn: string; moreOut: string; even: string; noNet: string;
  byApp: string;
  rewards: string;
  source: string;
}

const en: CashflowCopy = {
  heading: 'Money in {month}', calendar: 'Counted for the calendar month from the 1st — not the last 30 days.',
  inLabel: 'In', outLabel: 'Out', inHint: 'Seller payouts sent to you', outHint: 'Your completed payments',
  partial: 'Too many to read in full — not shown', unknown: 'Couldn’t read this side',
    partialWhy: 'This month has more records on that side than Life can read at once, so it is not shown. Trying again will not change this.',
  moreIn: 'In is more than out by {n}π', moreOut: 'Out is more than in by {n}π', even: 'In and out are equal',
  noNet: 'No balance while a side is unread.', byApp: 'By app',
  rewards: 'Campaign rewards are not counted here yet.',
  source: 'From the payment service and Commerce — Life keeps no copy.',
};

const COPY: Partial<Record<Locale, CashflowCopy>> = {
  en,
  ar: {
    heading: 'أموالك في {month}', calendar: 'محسوبة للشهر من أوله، وليس لآخر ٣٠ يومًا.',
    inLabel: 'دخل', outLabel: 'خرج', inHint: 'مستحقات البيع المرسلة إليك', outHint: 'مدفوعاتك المكتملة',
    partial: 'أكثر من أن تُقرأ كاملة — لا تُعرض', unknown: 'تعذّرت قراءة هذا الجانب',
    partialWhy: 'في هذا الشهر سجلات في هذا الجانب أكثر مما تستطيع Life قراءته مرة واحدة، لذلك لا يُعرض. إعادة المحاولة لن تغيّر ذلك.',
    moreIn: 'الداخل أكثر من الخارج بـ {n}π', moreOut: 'الخارج أكثر من الداخل بـ {n}π', even: 'الداخل يساوي الخارج',
    noNet: 'لا صافي ما دام أحد الجانبين غير مقروء.', byApp: 'حسب التطبيق',
    rewards: 'مكافآت الحملات غير محسوبة هنا بعد.',
    source: 'من خدمة الدفع وCommerce — لا تحتفظ Life بنسخة.',
  },
  es: {
    heading: 'Tu dinero en {month}', calendar: 'Contado para el mes calendario desde el día 1, no los últimos 30 días.',
    inLabel: 'Entra', outLabel: 'Sale', inHint: 'Pagos de ventas enviados a ti', outHint: 'Tus pagos completados',
    partial: 'Demasiados para leerlos completos: no se muestra', unknown: 'No se pudo leer este lado',
    partialWhy: 'Este mes ese lado tiene más registros de los que Life puede leer de una vez, así que no se muestra. Reintentar no lo cambiará.',
    moreIn: 'Entra más de lo que sale por {n}π', moreOut: 'Sale más de lo que entra por {n}π', even: 'Entra lo mismo que sale',
    noNet: 'Sin saldo mientras un lado no se lea.', byApp: 'Por app',
    rewards: 'Las recompensas de campañas aún no se cuentan aquí.',
    source: 'Del servicio de pagos y de Commerce; Life no guarda copia.',
  },
  fr: {
    heading: 'Votre argent en {month}', calendar: 'Compté sur le mois civil depuis le 1er, pas sur les 30 derniers jours.',
    inLabel: 'Entrées', outLabel: 'Sorties', inHint: 'Versements de ventes envoyés', outHint: 'Vos paiements terminés',
    partial: 'Trop nombreux pour être lus en entier — non affiché', unknown: 'Impossible de lire ce côté',
    partialWhy: 'Ce mois-ci, ce côté compte plus d’enregistrements que Life ne peut en lire d’un coup ; il n’est donc pas affiché. Réessayer n’y changera rien.',
    moreIn: 'Les entrées dépassent les sorties de {n}π', moreOut: 'Les sorties dépassent les entrées de {n}π', even: 'Entrées et sorties égales',
    noNet: 'Pas de solde tant qu’un côté n’est pas lu.', byApp: 'Par app',
    rewards: 'Les récompenses de campagne ne sont pas encore comptées ici.',
    source: 'Du service de paiement et de Commerce — Life n’en garde aucune copie.',
  },
  pt: {
    heading: 'Seu dinheiro em {month}', calendar: 'Contado no mês do calendário a partir do dia 1, não nos últimos 30 dias.',
    inLabel: 'Entra', outLabel: 'Sai', inHint: 'Repasses de vendas enviados a você', outHint: 'Seus pagamentos concluídos',
    partial: 'Muitos para ler por inteiro — não mostrado', unknown: 'Não foi possível ler este lado',
    partialWhy: 'Neste mês esse lado tem mais registros do que o Life consegue ler de uma vez, por isso não é mostrado. Tentar de novo não muda isso.',
    moreIn: 'Entra mais do que sai em {n}π', moreOut: 'Sai mais do que entra em {n}π', even: 'Entra o mesmo que sai',
    noNet: 'Sem saldo enquanto um lado não for lido.', byApp: 'Por app',
    rewards: 'Recompensas de campanhas ainda não são contadas aqui.',
    source: 'Do serviço de pagamentos e do Commerce — o Life não guarda cópia.',
  },
  tr: {
    heading: '{month} ayında paran', calendar: 'Ayın 1’inden itibaren takvim ayı için sayılır, son 30 gün değil.',
    inLabel: 'Giren', outLabel: 'Çıkan', inHint: 'Sana gönderilen satış ödemeleri', outHint: 'Tamamlanan ödemelerin',
    partial: 'Tamamı okunamayacak kadar çok — gösterilmiyor', unknown: 'Bu taraf okunamadı',
    partialWhy: 'Bu ay o tarafta Life’ın bir seferde okuyabileceğinden fazla kayıt var, bu yüzden gösterilmiyor. Tekrar denemek bunu değiştirmez.',
    moreIn: 'Giren, çıkandan {n}π fazla', moreOut: 'Çıkan, girenden {n}π fazla', even: 'Giren ve çıkan eşit',
    noNet: 'Bir taraf okunmadıkça bakiye yok.', byApp: 'Uygulamaya göre',
    rewards: 'Kampanya ödülleri burada henüz sayılmıyor.',
    source: 'Ödeme hizmetinden ve Commerce’ten — Life kopya tutmaz.',
  },
  ru: {
    heading: 'Ваши деньги в {month}', calendar: 'Считается за календарный месяц с 1-го числа, а не за последние 30 дней.',
    inLabel: 'Пришло', outLabel: 'Ушло', inHint: 'Выплаты продавцу, отправленные вам', outHint: 'Ваши завершённые платежи',
    partial: 'Слишком много, чтобы прочитать полностью — не показано', unknown: 'Эту сторону не удалось прочитать',
    partialWhy: 'В этом месяце на этой стороне больше записей, чем Life может прочитать за раз, поэтому она не показана. Повторная попытка этого не изменит.',
    moreIn: 'Пришло больше, чем ушло, на {n}π', moreOut: 'Ушло больше, чем пришло, на {n}π', even: 'Пришло столько же, сколько ушло',
    noNet: 'Итога нет, пока одна сторона не прочитана.', byApp: 'По приложениям',
    rewards: 'Награды кампаний здесь пока не учитываются.',
    source: 'Из платёжного сервиса и Commerce — Life не хранит копию.',
  },
  hi: {
    heading: '{month} में आपका पैसा', calendar: 'कैलेंडर महीने के लिए 1 तारीख़ से गिना गया — पिछले 30 दिन नहीं।',
    inLabel: 'आया', outLabel: 'गया', inHint: 'आपको भेजे गए बिक्री भुगतान', outHint: 'आपके पूरे हुए भुगतान',
    partial: 'पूरा पढ़ने के लिए बहुत ज़्यादा — नहीं दिखाया', unknown: 'यह हिस्सा पढ़ा नहीं जा सका',
    partialWhy: 'इस महीने उस हिस्से में इतने रिकॉर्ड हैं जितने Life एक बार में नहीं पढ़ सकता, इसलिए वह नहीं दिखाया गया। फिर कोशिश करने से यह नहीं बदलेगा।',
    moreIn: 'आया, गए से {n}π ज़्यादा', moreOut: 'गया, आए से {n}π ज़्यादा', even: 'आया और गया बराबर',
    noNet: 'जब तक एक हिस्सा न पढ़ा जाए, कोई शेष नहीं।', byApp: 'ऐप के हिसाब से',
    rewards: 'अभियान के इनाम अभी यहाँ नहीं गिने जाते।',
    source: 'भुगतान सेवा और Commerce से — Life कोई प्रति नहीं रखता।',
  },
  id: {
    heading: 'Uangmu di {month}', calendar: 'Dihitung untuk bulan kalender sejak tanggal 1 — bukan 30 hari terakhir.',
    inLabel: 'Masuk', outLabel: 'Keluar', inHint: 'Pembayaran penjualan yang dikirim kepadamu', outHint: 'Pembayaranmu yang selesai',
    partial: 'Terlalu banyak untuk dibaca penuh — tidak ditampilkan', unknown: 'Sisi ini tidak terbaca',
    partialWhy: 'Bulan ini sisi itu punya lebih banyak catatan daripada yang bisa dibaca Life sekaligus, jadi tidak ditampilkan. Mencoba lagi tidak akan mengubahnya.',
    moreIn: 'Masuk lebih banyak dari keluar {n}π', moreOut: 'Keluar lebih banyak dari masuk {n}π', even: 'Masuk sama dengan keluar',
    noNet: 'Tidak ada saldo selama satu sisi belum terbaca.', byApp: 'Per aplikasi',
    rewards: 'Hadiah kampanye belum dihitung di sini.',
    source: 'Dari layanan pembayaran dan Commerce — Life tidak menyimpan salinan.',
  },
  vi: {
    heading: 'Tiền của bạn trong {month}', calendar: 'Tính theo tháng dương lịch từ ngày 1 — không phải 30 ngày gần nhất.',
    inLabel: 'Vào', outLabel: 'Ra', inHint: 'Tiền bán hàng đã gửi cho bạn', outHint: 'Các khoản thanh toán đã hoàn tất',
    partial: 'Quá nhiều để đọc hết — không hiển thị', unknown: 'Không đọc được phía này',
    partialWhy: 'Tháng này phía đó có nhiều bản ghi hơn mức Life đọc được một lần, nên không hiển thị. Thử lại cũng không thay đổi điều này.',
    moreIn: 'Vào nhiều hơn ra {n}π', moreOut: 'Ra nhiều hơn vào {n}π', even: 'Vào và ra bằng nhau',
    noNet: 'Không có số dư khi một phía chưa đọc được.', byApp: 'Theo ứng dụng',
    rewards: 'Phần thưởng chiến dịch chưa được tính ở đây.',
    source: 'Từ dịch vụ thanh toán và Commerce — Life không giữ bản sao.',
  },
  ko: {
    heading: '{month}의 돈', calendar: '1일부터의 달력 기준 한 달입니다 — 최근 30일이 아닙니다.',
    inLabel: '들어온 돈', outLabel: '나간 돈', inHint: '받은 판매 정산금', outHint: '완료된 결제',
    partial: '너무 많아 전부 읽지 못함 — 표시하지 않음', unknown: '이쪽은 읽지 못했습니다',
    partialWhy: '이번 달 그쪽 기록이 Life가 한 번에 읽을 수 있는 양보다 많아 표시하지 않습니다. 다시 시도해도 바뀌지 않습니다.',
    moreIn: '들어온 돈이 {n}π 더 많음', moreOut: '나간 돈이 {n}π 더 많음', even: '들어온 돈과 나간 돈이 같음',
    noNet: '한쪽을 읽지 못하면 잔액을 보여 주지 않습니다.', byApp: '앱별',
    rewards: '캠페인 보상은 아직 여기에 포함되지 않습니다.',
    source: '결제 서비스와 Commerce에서 가져옵니다 — Life는 사본을 보관하지 않습니다.',
  },
  zh: {
    heading: '{month}的资金', calendar: '按自然月从 1 日起计算，而不是最近 30 天。',
    inLabel: '收入', outLabel: '支出', inHint: '已发给你的销售结算', outHint: '你已完成的付款',
    partial: '数量太多，无法完整读取——不显示', unknown: '这一侧未能读取',
    partialWhy: '本月这一侧的记录多于 Life 一次能读取的数量，因此不显示。重试也不会改变这一点。',
    moreIn: '收入比支出多 {n}π', moreOut: '支出比收入多 {n}π', even: '收支相等',
    noNet: '有一侧未读取时不显示结余。', byApp: '按应用',
    rewards: '活动奖励暂未计入此处。',
    source: '来自支付服务和 Commerce——Life 不保存副本。',
  },
};

export const cashflowCopy = (locale: Locale): CashflowCopy => COPY[locale] ?? en;
