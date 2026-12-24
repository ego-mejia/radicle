import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { formatDate } from '../../../../lib/format';
import { fetchSkillPacks, packKeys } from '../../../../services/api/skillPacks';
import { Grid, Note } from '../../../agents/views/AgentsView/style';
import { PackCard } from '../PackCard';

/** The gallery of packages (RAD-194). */
export function PackGrid() {
  const { t } = useTranslation();
  const packs = useQuery({ queryKey: packKeys.all, queryFn: fetchSkillPacks });
  if (packs.isPending) return <PageSpinner />;
  if (!packs.data)
    return (
      <LoadFailed
        error={packs.error}
        notFound={t('skills.packs.failed')}
        onRetry={() => void packs.refetch()}
      />
    );
  const first = packs.data[0];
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
      <Grid>
        {packs.data.map((pack) => (
          <PackCard key={pack.id} pack={pack} />
        ))}
      </Grid>
    </>
  );
}
