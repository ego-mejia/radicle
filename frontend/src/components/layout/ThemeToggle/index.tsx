import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSetTheme } from '../../../hooks/useSetTheme';
import { useThemeMode } from '../../../hooks/useThemeMode';
import { IconButton } from '../../ui/Button';

/** The sun/moon button of the top bars (Tickets and Docs). It switches between day and night
 * and saves the choice with the person's preferences, so it stays in every section. */
export function ThemeToggle() {
  const { t } = useTranslation();
  const { mode } = useThemeMode();
  const setTheme = useSetTheme();
  const toDay = mode === 'dark';
  return (
    <IconButton
      label={toDay ? t('nav.lightMode') : t('nav.darkMode')}
      onClick={() => setTheme(toDay ? 'light' : 'dark')}
    >
      {toDay ? <Sun /> : <Moon />}
    </IconButton>
  );
}
