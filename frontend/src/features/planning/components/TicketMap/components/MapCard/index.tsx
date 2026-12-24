import { useNavigate } from '@tanstack/react-router';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CategoryIcon } from '../../../../../../components/icons/CategoryIcon';
import { TicketKey } from '../../../../../../components/ui/Badge';
import { IconButton } from '../../../../../../components/ui/Button';
import { Menu } from '../../../../../../components/ui/Menu';
import type { Spot } from '../../../../lib/ticketMap';
import * as S from './style';

type Props = {
  spot: Spot;
  steps: number | null;
  moving: boolean;
  /** An arrow being drawn would end here. */
  target: boolean;
  /** Up to which wave it can go; the last one is new. */
  waves: number;
  canMove: boolean;
  canLink: boolean;
  onOpen: () => void;
  onGrab: (e: React.PointerEvent) => void;
  onWire: (e: React.PointerEvent) => void;
  onMove: (wave: number | null) => void;
};

/** A ticket of the map: its state, its name and how far it got in the flow that solves it. */
export function MapCard(props: Props) {
  const { spot, steps, moving, target, waves, canMove, canLink } = props;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { ticket, wave } = spot;
  const { flow, status } = ticket;
  const live = flow?.status === 'active';
  const said = flow
    ? live && flow.waiting
      ? t('planning.canvas.waits')
      : t('planning.canvas.steps', { done: flow.done, count: flow.count })
    : steps !== null
      ? t('planning.canvas.noSteps', { count: steps })
      : '';
  const others = Array.from({ length: waves }, (_, i) => i + 1).filter((n) => n !== wave);
  const moves = others.map((n) => ({
    key: String(n),
    label: t(n === waves ? 'milestones.waves.moveNew' : 'milestones.waves.moveTo', { wave: n }),
    onSelect: () => props.onMove(n),
  }));
  const back = {
    key: 'links',
    label: t('milestones.waves.follow'),
    onSelect: () => props.onMove(null),
  };
  const open = {
    key: 'open',
    label: t('flows.live.ticket'),
    onSelect: () => void navigate({ to: '/t/$key', params: { key: ticket.key } }),
  };
  return (
    <S.Card
      data-ticket={ticket.key}
      style={{ left: spot.x, top: spot.y }}
      $moving={moving}
      $target={target}
      $done={status.category === 'done'}
      $waits={Boolean(live && flow?.waiting)}
    >
      <S.Open
        type="button"
        aria-label={[ticket.key, ticket.title, status.name, said].filter(Boolean).join(', ')}
        $movable={canMove}
        onPointerDown={props.onGrab}
        onClick={props.onOpen}
      >
        <S.Top>
          <CategoryIcon category={status.category} title={status.name} />
          <TicketKey>{ticket.key}</TicketKey>
          <S.Steps $waits={Boolean(live && flow?.waiting)}>{said}</S.Steps>
        </S.Top>
        <S.Title>{ticket.title}</S.Title>
        {flow && live && (
          <S.Track aria-hidden>
            {Array.from({ length: flow.count }, (_, i) => (
              <S.Tick key={i} $on={i < flow.done} />
            ))}
          </S.Track>
        )}
      </S.Open>
      <S.More>
        <Menu
          align="end"
          trigger={
            <IconButton label={t('planning.canvas.more', { key: ticket.key })}>
              <MoreHorizontal />
            </IconButton>
          }
          items={[
            open,
            ...(canMove ? [{ separator: true as const, key: 'sep' }, ...moves] : []),
            ...(canMove && ticket.moved ? [back] : []),
          ]}
        />
      </S.More>
      {canLink && (
        <S.Port
          role="presentation"
          title={t('planning.canvas.draw')}
          onPointerDown={(e) => {
            e.stopPropagation();
            props.onWire(e);
          }}
        />
      )}
    </S.Card>
  );
}
