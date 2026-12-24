import { useTranslation } from 'react-i18next';
import type { WavesBlock } from '../types';
import { WaveCard } from './components/WaveCard';
import { WaveHead } from './components/WaveHead';
import { largest } from './sizes';
import * as S from './style';

/** Tickets in waves: each column can be done at the same time, once the one before it ends. */
export function Waves({ waves }: Pick<WavesBlock, 'waves'>) {
  const { t } = useTranslation();
  const max = largest(waves);
  return (
    <S.Columns aria-label={t('blocks.waves.label')}>
      {waves.map((wave, i) => (
        <S.Column key={i} $current={wave.current} aria-current={wave.current ? 'step' : undefined}>
          <WaveHead wave={wave} />
          <S.Tickets>
            {wave.tickets.map((ticket) => (
              <li key={ticket.key}>
                <WaveCard ticket={ticket} max={max} />
              </li>
            ))}
          </S.Tickets>
        </S.Column>
      ))}
    </S.Columns>
  );
}
