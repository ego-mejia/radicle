import { createLink } from '@tanstack/react-router';
import { CalendarRange, CircleCheckBig, Menu, MessageCircle, Ticket } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApprovals } from '../../../features/approvals/lib/approvals';
import { openRadi } from '../../../features/assistant/lib/open';
import * as S from './style';

const ItemLink = createLink(S.Item);

/** On a phone, the bar at the bottom (ui.md, Navegación): To approve, Radi, Planning, Tickets
 * and More, which opens the sidebar with everything else. */
export function MobileBar({ onMore }: { onMore: () => void }) {
  const { t } = useTranslation();
  const { items } = useApprovals();
  return (
    <S.Bar aria-label={t('nav.mobileNav')}>
      <ItemLink to="/approvals">
        <CircleCheckBig aria-hidden />
        {items.length > 0 && <S.Count>{items.length}</S.Count>}
        <span>{t('nav.approvals')}</span>
      </ItemLink>
      <S.Item as="button" type="button" onClick={openRadi}>
        <MessageCircle aria-hidden />
        <span>{t('nav.radi')}</span>
      </S.Item>
      <ItemLink to="/planning">
        <CalendarRange aria-hidden />
        <span>{t('nav.planning')}</span>
      </ItemLink>
      <ItemLink to="/tickets">
        <Ticket aria-hidden />
        <span>{t('nav.tickets')}</span>
      </ItemLink>
      <S.Item as="button" type="button" onClick={onMore}>
        <Menu aria-hidden />
        <span>{t('nav.more')}</span>
      </S.Item>
    </S.Bar>
  );
}
