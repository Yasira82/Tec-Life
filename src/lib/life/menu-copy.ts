// The words the redesign's side menu adds (docs/ME_DRAWER_DESIGN.md), in all twelve languages.
// Everything else in the menu and its sheets reuses words that already exist (session-copy,
// me-copy, the dictionaries). A missing language is English. «Life Pro» is the product's name
// and is not translated.
import type { Locale } from '@/lib/i18n/locales';

export interface MenuCopy {
  /** The ☰ button's name, and the menu dialog's. */
  menu: string;
  /** The menu item and the sheet title: one way into the three privacy sections (D-M3). */
  privacy: string;
  /** The heading over the kept conversations in the menu. */
  conversations: string;
  /** Me's button that opens the one Settings sheet. */
  allSettings: string;
  /** Under Me's short skills list: how many more are in the sheet. `{n}` = the count. */
  moreSkills: string;
}

const en: MenuCopy = { menu: 'Menu', privacy: 'Privacy and what the coach reads', conversations: 'Conversations', allSettings: 'All settings', moreSkills: '+{n} more' };
const ar: MenuCopy = { menu: 'القائمة', privacy: 'الخصوصية وما يقرأه المدرب', conversations: 'المحادثات', allSettings: 'كل الإعدادات', moreSkills: '+{n} أخرى' };
const es: MenuCopy = { menu: 'Menú', privacy: 'Privacidad y lo que lee el coach', conversations: 'Conversaciones', allSettings: 'Todos los ajustes', moreSkills: '+{n} más' };
const fr: MenuCopy = { menu: 'Menu', privacy: 'Confidentialité et ce que lit le coach', conversations: 'Conversations', allSettings: 'Tous les réglages', moreSkills: '+{n} de plus' };
const pt: MenuCopy = { menu: 'Menu', privacy: 'Privacidade e o que o coach lê', conversations: 'Conversas', allSettings: 'Todas as configurações', moreSkills: '+{n} mais' };
const tr: MenuCopy = { menu: 'Menü', privacy: 'Gizlilik ve koçun okudukları', conversations: 'Sohbetler', allSettings: 'Tüm ayarlar', moreSkills: '+{n} daha' };
const ru: MenuCopy = { menu: 'Меню', privacy: 'Конфиденциальность и что читает коуч', conversations: 'Разговоры', allSettings: 'Все настройки', moreSkills: 'ещё {n}' };
const hi: MenuCopy = { menu: 'मेनू', privacy: 'गोपनीयता और कोच क्या पढ़ता है', conversations: 'बातचीत', allSettings: 'सभी सेटिंग्स', moreSkills: '+{n} और' };
const id: MenuCopy = { menu: 'Menu', privacy: 'Privasi dan yang dibaca pelatih', conversations: 'Percakapan', allSettings: 'Semua pengaturan', moreSkills: '+{n} lagi' };
const vi: MenuCopy = { menu: 'Menu', privacy: 'Quyền riêng tư và những gì huấn luyện viên đọc', conversations: 'Cuộc trò chuyện', allSettings: 'Tất cả cài đặt', moreSkills: '+{n} nữa' };
const ko: MenuCopy = { menu: '메뉴', privacy: '개인정보와 코치가 읽는 것', conversations: '대화', allSettings: '모든 설정', moreSkills: '+{n}개 더' };
const zh: MenuCopy = { menu: '菜单', privacy: '隐私与教练可读的内容', conversations: '对话', allSettings: '全部设置', moreSkills: '还有 {n} 项' };

const COPY: Partial<Record<Locale, MenuCopy>> = { en, ar, es, fr, pt, tr, ru, hi, id, vi, ko, zh };
export const menuCopy = (locale: Locale): MenuCopy => COPY[locale] ?? en;
