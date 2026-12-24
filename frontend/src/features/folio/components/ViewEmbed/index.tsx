import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { BlockView } from '../../../../components/blocks/BlockView';
import type { ViewRange } from '../../../../components/blocks/spec';
import { isApiError } from '../../../../services/api/client';
import { customViewKeys, fetchCustomView } from '../../../../services/api/customViews';
import { Box, Error } from '../TicketTable/style';
import { Blocks, Head } from '../WavesEmbed/style';

type Props = { id: string; range: ViewRange | null; title: string | null };

/** A saved view inside a page (RAD-178): its blocks with the tickets this reader can see,
 * refreshed while the page is open. */
export function ViewEmbed({ id, range, title }: Props) {
  const { t, i18n } = useTranslation();
  const { data, error } = useQuery({
    queryKey: [...customViewKeys.drawn(id, i18n.language), 'embed', range],
    queryFn: () => fetchCustomView(id, range ?? undefined, i18n.language),
    staleTime: 15 * 1000,
    refetchInterval: 60 * 1000,
    retry: false,
  });
  const name = data?.title ?? title ?? t('folio.savedView.view');
  return (
    <Box aria-label={name} aria-busy={!data && !error}>
      <Head>
        <strong>{name}</strong>
        {data ? (
          <>
            <span>{data.subtitle}</span>
            <Link to="/views/$id" params={{ id }}>
              {t('folio.savedView.open')}
            </Link>
          </>
        ) : null}
      </Head>
      {error ? (
        <Error role="alert">
          {t(isApiError(error, 404) ? 'folio.savedView.gone' : 'folio.savedView.failed')}
        </Error>
      ) : (
        <Blocks>
          {data?.blocks.map((block, i) => (
            <BlockView key={i} block={block} />
          ))}
        </Blocks>
      )}
    </Box>
  );
}
