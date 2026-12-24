import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TicketKey } from '../../../../../../components/ui/Badge';
import { IconButton } from '../../../../../../components/ui/Button';
import { Input } from '../../../../../../components/ui/Input';
import { searchTickets, ticketKeys } from '../../../../../../services/api/tickets';
import { TICKET_TYPE } from '../../../TicketMap';
import * as S from '../../style';

/** The tickets that go nowhere yet: drag one to a wave, or add it with its button. */
export function TicketList({ project, onAdd }: { project: string; onAdd: (key: string) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const q = `project = ${project} AND milestone is empty AND category != done AND type != draft`;
  const { data } = useQuery({
    queryKey: ticketKeys.search(q),
    queryFn: () => searchTickets(q, undefined, 200),
  });
  const said = text.trim().toLowerCase();
  const found = (data?.items ?? []).filter((x) =>
    `${x.key} ${x.title}`.toLowerCase().includes(said),
  );
  return (
    <S.Group>
      <h3>{t('planning.canvas.list.title')}</h3>
      <S.Muted>{t('planning.canvas.list.help')}</S.Muted>
      {(data?.items.length ?? 0) > 6 && (
        <Input
          type="search"
          aria-label={t('planning.canvas.list.search')}
          placeholder={t('planning.canvas.list.search')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      <S.List data-scroll>
        {found.map((ticket) => (
          <S.Item
            key={ticket.key}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(TICKET_TYPE, ticket.key);
              e.dataTransfer.effectAllowed = 'copy';
            }}
          >
            <TicketKey>{ticket.key}</TicketKey>
            <span>{ticket.title}</span>
            <IconButton
              label={t('planning.canvas.list.add', { key: ticket.key })}
              onClick={() => onAdd(ticket.key)}
            >
              <Plus />
            </IconButton>
          </S.Item>
        ))}
      </S.List>
      {data && found.length === 0 && (
        <S.Muted>{t(said ? 'planning.canvas.list.none' : 'planning.canvas.list.all')}</S.Muted>
      )}
    </S.Group>
  );
}
