import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryIcon } from '../../../../icons/CategoryIcon';
import { TicketKey } from '../../../../ui/Badge';
import type { WaveTicket } from '../../../types';
import * as S from './style';

type Props = {
  ticket: WaveTicket;
  /** The largest size of the whole plan. */
  max: number;
  /** The ticket's name as a link, when there is a page to open. */
  title?: ReactNode;
  actions?: ReactNode;
};

/** A ticket of a wave: its state, its name, its size as a bar and why it may not fit. */
export function WaveCard({ ticket, max, title, actions }: Props) {
  const { t } = useTranslation();
  const state = ticket.state ?? 'todo';
  return (
    <S.Card data-state={state}>
      <S.Top>
        <CategoryIcon category={state} title={t(`ticket.categories.${state}`)} />
        <TicketKey>{ticket.key}</TicketKey>
        {ticket.size_label ? <S.Size>{ticket.size_label}</S.Size> : null}
        {actions}
      </S.Top>
      <S.Title>{title ?? ticket.title}</S.Title>
      {ticket.size ? (
        <S.Track aria-hidden>
          <S.Fill style={{ width: `${(ticket.size / max) * 100}%` }} />
        </S.Track>
      ) : null}
      {ticket.warning ? <S.Warning>{ticket.warning}</S.Warning> : null}
    </S.Card>
  );
}
