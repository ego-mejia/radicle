import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WaveLink } from '../../../../../../services/api/milestoneWaves';
import type { Arrow } from '../../../../lib/ticketMap';
import * as S from './style';

type Props = {
  arrows: Arrow[];
  canLink: boolean;
  onUnlink: (link: WaveLink) => void;
  /** The one being drawn. */
  children?: React.ReactNode;
};

/** Who blocks who, under the cards. Each one has a button in its middle that takes it away. */
export function Arrows({ arrows, canLink, onUnlink, children }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <S.Lines aria-hidden>
        <defs>
          <S.Head id="map-arrow" viewBox="0 0 8 8" refX="7" refY="4" orient="auto">
            <path d="M0 0.5 L7 4 L0 7.5 Z" />
          </S.Head>
        </defs>
        {arrows.map(({ link, path, state }) => (
          <S.Line key={link.id} $state={state} d={path} />
        ))}
        {children}
      </S.Lines>
      {arrows.map(({ link, at, state }) => {
        const label = t(`planning.canvas.arrow.${state}`, {
          source: link.source,
          target: link.target,
        });
        return canLink ? (
          <S.Remove
            key={link.id}
            type="button"
            style={{ left: at.x, top: at.y }}
            title={`${label} ${t('planning.canvas.arrow.remove')}`}
            aria-label={`${label} ${t('planning.canvas.arrow.remove')}`}
            onClick={() => onUnlink(link)}
          >
            <X aria-hidden />
          </S.Remove>
        ) : (
          <S.Said key={link.id}>{label}</S.Said>
        );
      })}
    </>
  );
}
