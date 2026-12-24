import type { StorageApi } from 'orca';
import { setLocale } from './i18n';

/** Radicle speaks Orca's language until someone picks the other one in the panel. */

const CHOSEN = 'language';
export type Language = 'en' | 'es';

export function speaker(
  storage: Pick<StorageApi, 'get' | 'set' | 'onDidChange'>,
  orcaLocale: string,
  /** The language is known, or it changed in another page. */
  onChange: () => void,
): { choose: (language: Language) => Promise<void> } {
  const speak = async () => {
    const chosen = await storage.get(CHOSEN);
    const locale = chosen === 'es' || chosen === 'en' ? chosen : orcaLocale;
    setLocale(locale);
    document.documentElement.lang = locale;
    onChange();
    // The worker writes in the status bar and has no other way to know the language.
    await storage.set('locale', locale);
  };
  storage.onDidChange(({ key }) => {
    if (key === CHOSEN) void speak();
  });
  void speak();
  return {
    async choose(language) {
      await storage.set(CHOSEN, language);
      await speak();
    },
  };
}
