// Локализация. Базовый язык — русский: ключом служит исходная русская строка,
// поэтому интерфейс всегда остаётся читаемым, а словари kk/en можно пополнять
// постепенно, не трогая компоненты.
import { create } from 'zustand';
import { en } from './en';
import { kk } from './kk';

export type Lang = 'ru' | 'kk' | 'en';
const dictionaries: Record<Lang, Record<string, string>> = { ru: {}, kk, en };

export const LANGS: { id: Lang; label: string }[] = [
  { id: 'ru', label: 'Русский' },
  { id: 'kk', label: 'Қазақша (частично)' },
  { id: 'en', label: 'English (partial)' },
];

interface LangState {
  lang: Lang;
  setLang: (l: Lang) => void;
}

export const useLang = create<LangState>((set) => ({
  lang: (localStorage.getItem('packora.lang') as Lang) || 'ru',
  setLang: (lang) => {
    localStorage.setItem('packora.lang', lang);
    document.documentElement.lang = lang;
    set({ lang });
  },
}));

export function translate(key: string, lang: Lang = useLang.getState().lang): string {
  return dictionaries[lang][key] ?? key;
}

/** Хук перевода: const t = useT(); t('Сохранить') */
export function useT() {
  const lang = useLang((s) => s.lang);
  return (key: string) => translate(key, lang);
}
