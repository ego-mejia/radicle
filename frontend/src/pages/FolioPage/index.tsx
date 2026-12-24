import { useQuery } from '@tanstack/react-query';
import { Outlet } from '@tanstack/react-router';
import { Menu as MenuIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppNav } from '../../components/layout/AppNav';
import { AppShell } from '../../components/layout/AppSidebar/style';
import { ThemeToggle } from '../../components/layout/ThemeToggle';
import { IconButton } from '../../components/ui/Button';
import { Assistant } from '../../features/assistant/components/Assistant';
import { TopbarSearch } from '../../features/folio/components/TopbarSearch';
import { WriteButton } from '../../features/folio/components/WriteButton';
import { NotificationBell } from '../../features/notifications/components/NotificationBell';
import { useApplyPreferences } from '../../hooks/useApplyPreferences';
import { useSuiteShortcuts } from '../../hooks/useSuiteShortcuts';
import { useTimeZone } from '../../hooks/useTimeZone';
import { fetchFolioMe, folioKeys } from '../../services/api/folio';
import * as S from './style';

/** Docs' shell: the app's one sidebar on the left (ADR 0047) and a slim bar with search,
 * notifications, day/night and Write over the content. It applies the saved preferences too,
 * so the app keeps the person's theme when it opens on Docs. */
export function FolioPage() {
  const { t } = useTranslation();
  useApplyPreferences();
  useTimeZone();
  const [navOpen, setNavOpen] = useState(false);
  const { data: folio } = useQuery({ queryKey: folioKeys.me, queryFn: fetchFolioMe });
  useSuiteShortcuts();
  const writer = folio?.role === 'admin' || folio?.role === 'creator';

  return (
    <>
      <S.SkipLink href="#content">{t('nav.skip')}</S.SkipLink>
      <AppShell>
        <AppNav open={navOpen} onClose={() => setNavOpen(false)} />
        <S.Main>
          <S.Bar>
            <S.MenuButton>
              <IconButton label={t('folio.nav.menu')} onClick={() => setNavOpen(true)}>
                <MenuIcon />
              </IconButton>
            </S.MenuButton>
            <S.Search>
              <TopbarSearch />
            </S.Search>
            <S.Actions>
              <NotificationBell />
              <ThemeToggle />
              {writer && <WriteButton />}
            </S.Actions>
          </S.Bar>
          <S.Content id="content" tabIndex={-1}>
            <Outlet />
          </S.Content>
        </S.Main>
      </AppShell>
      <Assistant />
    </>
  );
}
