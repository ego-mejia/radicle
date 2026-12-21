import { useCallback } from 'react';
import type { ThemePreference } from '../contexts/themeMode';
import { useMe } from './useMe';
import { usePreferences } from './usePreferences';
import { useThemeMode } from './useThemeMode';

/** Changes the theme and, for people, saves it with their preferences. The app shell applies
 * the saved preferences each time it mounts (coming back from Docs, for one), so a theme kept
 * only in this browser would switch back. */
export function useSetTheme() {
  const me = useMe();
  const { setPreference } = useThemeMode();
  const { save } = usePreferences();
  return useCallback(
    (next: ThemePreference) => {
      setPreference(next);
      if (me.kind === 'human') save({ theme: next });
    },
    [me.kind, setPreference, save],
  );
}
