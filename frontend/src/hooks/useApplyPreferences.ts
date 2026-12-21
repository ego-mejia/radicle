import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { ThemePreference } from '../contexts/themeMode';
import { usePreferences } from './usePreferences';
import { useThemeMode } from './useThemeMode';

/** Applies the saved preferences (theme, language, density) when the app shell mounts and
 * whenever they change. Theme changes go through useSetTheme, which saves them too. */
export function useApplyPreferences() {
  const { i18n } = useTranslation();
  const { prefs } = usePreferences();
  const { setPreference } = useThemeMode();
  useEffect(() => {
    if (!prefs) return;
    setPreference(prefs.theme as ThemePreference);
    if (prefs.language) void i18n.changeLanguage(prefs.language);
    document.documentElement.dataset.density = prefs.density;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs]);
  return prefs;
}
