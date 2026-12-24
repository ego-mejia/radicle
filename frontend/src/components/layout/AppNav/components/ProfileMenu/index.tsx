import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CircleHelp, LogOut, Moon, Sun, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMe } from '../../../../../hooks/useMe';
import { useSetTheme } from '../../../../../hooks/useSetTheme';
import { useThemeMode } from '../../../../../hooks/useThemeMode';
import { logout } from '../../../../../services/api/auth';
import { Avatar } from '../../../../ui/Avatar';
import { Menu } from '../../../../ui/Menu';
import * as S from '../../../AppSidebar/style';

/** The person at the bottom of the sidebar: profile, theme and, outside the Mac app, sign out. */
export function ProfileMenu() {
  const { t } = useTranslation();
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { mode } = useThemeMode();
  const setTheme = useSetTheme();

  const signOut = async () => {
    await logout();
    queryClient.clear();
    await navigate({ to: '/login', search: { next: undefined } });
  };

  return (
    <Menu
      align="start"
      trigger={
        <S.Profile aria-label={t('nav.profile')}>
          <Avatar handle={me.handle} name={me.display_name} size={28} />
          <div>
            {me.display_name}
            <small>@{me.handle}</small>
          </div>
        </S.Profile>
      }
      items={[
        {
          key: 'profile',
          label: t('nav.profile'),
          icon: <UserRound />,
          onSelect: () => void navigate({ to: '/me' }),
        },
        {
          key: 'help',
          label: t('help.title'),
          icon: <CircleHelp />,
          onSelect: () => void navigate({ to: '/help' }),
        },
        {
          key: 'theme',
          label: mode === 'dark' ? t('nav.lightMode') : t('nav.darkMode'),
          icon: mode === 'dark' ? <Sun /> : <Moon />,
          onSelect: () => setTheme(mode === 'dark' ? 'light' : 'dark'),
        },
        // The Mac app's owner enters without a password, so there is no signing out (ADR 0051).
        ...(me.desktop
          ? []
          : [
              {
                key: 'logout',
                label: t('nav.logout'),
                icon: <LogOut />,
                onSelect: () => void signOut(),
              },
            ]),
      ]}
    />
  );
}
