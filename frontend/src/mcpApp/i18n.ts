// The chat view needs only the kit's texts, not the whole app's: the page stays small.
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { blocks as en } from '../i18n/locales/en.json';
import { blocks as es } from '../i18n/locales/es.json';

void i18n.use(initReactI18next).init({
  resources: { en: { translation: { blocks: en } }, es: { translation: { blocks: es } } },
  lng: navigator.language.startsWith('es') ? 'es' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});
