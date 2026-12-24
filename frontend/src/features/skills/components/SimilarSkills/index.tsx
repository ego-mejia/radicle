import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Spinner } from '../../../../components/ui/Spinner';
import { useDebounced } from '../../../../hooks/useDebounced';
import { useMe } from '../../../../hooks/useMe';
import type { Agent } from '../../../../services/api/agents';
import { searchSkills, skillSearchKey } from '../../../../services/api/skillSearch';
import { useTakeSkill } from '../../hooks/useTakeSkill';
import { MatchRow } from './components/MatchRow';
import * as S from './style';

/** From how many letters it looks by what skills do, besides by name. */
export const ASKS = 3;
const SHOWN = 6;

type Props = {
  /** What the person wrote in the search box. */
  text: string;
  /** Skills already on the page, by slug. */
  hide?: string[];
  /** On an agent's page, who gets the skill. */
  agent?: Agent;
};

/** The skills that do something like what is asked, here or in a package, and why (RAD-209). */
export function SimilarSkills({ text, hide = [], agent }: Props) {
  const { t } = useTranslation();
  const admin = useMe().is_instance_admin;
  const q = useDebounced(text.trim(), 250);
  const take = useTakeSkill(agent);
  const { data, isError } = useQuery({
    queryKey: skillSearchKey(q),
    queryFn: () => searchSkills(q),
    enabled: q.length >= ASKS,
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) => (state.data?.indexing ? 4000 : false),
  });
  if (text.trim().length < ASKS) return null;

  const found = data?.items.filter((m) => !(m.installed && hide.includes(m.slug)));
  if (isError || found?.length === 0) {
    const none = t(isError ? 'skills.noneFiltered' : 'skills.similar.none');
    return hide.length ? null : <EmptyState plant="pot" title={none} />;
  }
  return (
    <S.Similar aria-label={t('skills.similar.title')}>
      <h2>{t('skills.similar.title')}</h2>
      {data?.by_meaning && <small>{t('skills.similar.order')}</small>}
      {!found ? (
        <Spinner />
      ) : (
        <S.List>
          {found.slice(0, SHOWN).map((match) => (
            <MatchRow
              key={`${match.pack ?? ''}/${match.slug}`}
              match={match}
              agent={agent}
              busy={take.isPending && take.variables === match}
              onTake={admin && !take.isPending ? () => take.mutate(match) : undefined}
              admin={admin}
            />
          ))}
        </S.List>
      )}
      {data?.indexing && <small role="status">{t('skills.similar.indexing')}</small>}
      {data && !data.by_meaning && (
        <small>
          {t('skills.similar.onlyWords')}{' '}
          {admin && (
            <Link to="/folio/admin" search={{ tab: 'models' }}>
              {t('skills.similar.turnOn')}
            </Link>
          )}
        </small>
      )}
    </S.Similar>
  );
}
