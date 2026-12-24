import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { BlockView } from '../../../../components/blocks/BlockView';
import { isApiError } from '../../../../services/api/client';
import { fetchMilestoneWaves, waveKeys, wavesView } from '../../../../services/api/milestoneWaves';
import { Box, Error } from '../TicketTable/style';
import * as S from './style';

type Props = { project: string; milestone: string; view: 'waves' | 'load' };

/** A milestone's waves or load inside a page (RAD-214): the same blocks as in the chat, with
 * the tickets Docket shows this reader, refreshed while the page is open. */
export function WavesEmbed({ project, milestone, view }: Props) {
  const { t, i18n } = useTranslation();
  const { data, error } = useQuery({
    queryKey: [...waveKeys.milestone(project, milestone), i18n.language],
    queryFn: () => fetchMilestoneWaves(project, milestone, i18n.language),
    staleTime: 15 * 1000,
    refetchInterval: 60 * 1000,
    retry: false,
  });
  const found = data && wavesView(data);
  const blocks = found ? (view === 'load' ? found.load : [found.waves ?? found.figures]) : [];
  return (
    <Box aria-label={`${project} · ${milestone}`} aria-busy={!data && !error}>
      <S.Head>
        <strong>
          {project} · {milestone}
        </strong>
        {data ? (
          <Link
            to="/p/$key/milestones/$name"
            params={{ key: project, name: milestone }}
            search={view === 'load' ? { tab: 'load' } : {}}
          >
            {t('folio.waves.open')}
          </Link>
        ) : null}
      </S.Head>
      {error ? (
        <Error role="alert">{isApiError(error) ? error.message : t('folio.waves.failed')}</Error>
      ) : (
        <S.Blocks>
          {blocks.map((block, i) => (
            <BlockView key={i} block={block} />
          ))}
        </S.Blocks>
      )}
    </Box>
  );
}
