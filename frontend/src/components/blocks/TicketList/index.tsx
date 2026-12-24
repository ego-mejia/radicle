import { useTranslation } from 'react-i18next';
import { Badge, TicketKey } from '../../ui/Badge';
import type { ListBlock } from '../types';
import * as S from './style';

/** Tickets as rows: key, title, status, who has it and when it is due. */
export function TicketList({ tickets, empty }: Pick<ListBlock, 'tickets' | 'empty'>) {
  const { t } = useTranslation();
  if (tickets.length === 0) return <S.Empty>{empty ?? t('blocks.list.empty')}</S.Empty>;
  return (
    <S.List aria-label={t('blocks.list.label')}>
      {tickets.map((ticket) => (
        <S.Row key={ticket.key}>
          <TicketKey>{ticket.key}</TicketKey>
          <S.Title>{ticket.title}</S.Title>
          <S.Meta>
            {ticket.status ? <Badge>{ticket.status}</Badge> : null}
            {ticket.assignee ? <span>@{ticket.assignee}</span> : null}
            {ticket.due ? <span>{ticket.due}</span> : null}
          </S.Meta>
          {ticket.note ? <S.Note>{ticket.note}</S.Note> : null}
        </S.Row>
      ))}
    </S.List>
  );
}
