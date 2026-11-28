import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';

export const LANGUAGES = [
  { id: 'pt-BR', label: 'Português' },
  { id: 'en', label: 'English' },
] as const;
const STORAGE_KEY = 'luna-language';

function initialLanguage(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.some((l) => l.id === saved)) return saved as string;
  } catch {
    // storage unavailable: follow the system language
  }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}

const lng = initialLanguage();

void i18n.use(initReactI18next).init({
  lng,
  fallbackLng: 'en',
  resources: { en: { translation: en }, 'pt-BR': { translation: ptBR } },
  interpolation: { escapeValue: false },
});

export function setLanguage(id: string): void {
  void i18n.changeLanguage(id);
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // the choice still applies until the app closes
  }
}

export default i18n;
