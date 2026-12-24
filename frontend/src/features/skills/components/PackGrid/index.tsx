import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useMe } from '../../../../hooks/useMe';
import { formatDate } from '../../../../lib/format';
import { fetchSkillPacks, packKeys } from '../../../../services/api/skillPacks';
import { Grid, Note } from '../../../agents/views/AgentsView/style';
import { PackCard } from '../PackCard';
import { PackLinkForm } from '../PackLinkForm';
import { SimilarSkills } from '../SimilarSkills';
import * as S from './style';

/** The gallery of packages (RAD-194). */
export function PackGrid() {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const admin = useMe().is_instance_admin;
  const packs = useQuery({
    queryKey: packKeys.all,
    queryFn: fetchSkillPacks,
    refetchInterval: ({ state }) =>
      state.data?.some((p) => p.link?.state === 'reading') ? 3000 : false,
  });
  if (packs.isPending) return <PageSpinner />;
  if (!packs.data)
    return (
      <LoadFailed
        error={packs.error}
        notFound={t('skills.packs.failed')}
        onRetry={() => void packs.refetch()}
      />
    );
  const first = packs.data.find((p) => !p.link);
  const count = packs.data.reduce((sum, pack) => sum + pack.skills.length, 0);
  return (
    <>
      {first && (
        <Note>
          <ShieldCheck aria-hidden size={18} />
          <span>
            {t('skills.packs.note', {
              reviewer: first.reviewer,
              date: formatDate(first.reviewed_at),
            })}
          </span>
        </Note>
      )}
      {admin && <PackLinkForm />}
      <S.Search
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={t('skills.packs.search', { count })}
        placeholder={t('skills.packs.search', { count })}
      />
      <SimilarSkills text={text} />
      <Grid>
        {packs.data.map((pack) => (
          <PackCard key={pack.id} pack={pack} />
        ))}
      </Grid>
    </>
  );
}
