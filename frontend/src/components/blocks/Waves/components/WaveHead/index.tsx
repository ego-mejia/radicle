import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../ui/Badge';
import type { Wave } from '../../../types';
import * as S from './style';

type Props = {
  wave: Omit<Wave, 'tickets'> & { tickets: Pick<Wave['tickets'][number], 'state'>[] };
};

/** A wave's name, how long it takes and how much of it is done. */
export function WaveHead({ wave }: Props) {
  const { t } = useTranslation();
  const total = wave.tickets.length;
  const done = wave.tickets.filter((ticket) => ticket.state === 'done').length;
  return (
    <S.Head>
      <S.Name>
        <strong>{wave.label}</strong>
        {wave.current ? <Badge tone="accent">{t('blocks.waves.current')}</Badge> : null}
      </S.Name>
      {wave.detail ? <S.Detail>{wave.detail}</S.Detail> : null}
      <S.Track
        role="progressbar"
        aria-label={t('blocks.waves.done', { done, total })}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <S.Fill style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </S.Track>
      <S.Detail aria-hidden>{t('blocks.waves.done', { done, total })}</S.Detail>
    </S.Head>
  );
}
