import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Eye, ShieldCheck, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { formatDate } from '../../../../lib/format';
import { fetchSkillPack, packKeys } from '../../../../services/api/skillPacks';
import { Note } from '../../../agents/views/AgentsView/style';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { commitUrl, inLanguage } from '../../lib/packs';
import { PackChoose } from '../PackChoose';
import { PackPicture } from '../PackPicture';
import { PackSample } from '../PackSample';
import { PackSkills } from '../PackSkills';
import type { SkillPackDetail } from '../../../../services/api/skillPacks';
import * as S from './style';

/** One package: where it comes from, what the review said, and its skills. */
export function PackDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery({
    queryKey: packKeys.detail(id),
    queryFn: () => fetchSkillPack(id),
  });
  if (data) return <Detail pack={data} />;
  if (!error) return <PageSpinner />;
  return (
    <LoadFailed
      error={error}
      notFound={t('skills.packs.notFound')}
      onRetry={() => void refetch()}
    />
  );
}

function Detail({ pack }: { pack: SkillPackDetail }) {
  const { t, i18n } = useTranslation();
  const [sample, setSample] = useState(false);
  const commit = pack.installed?.commit ?? pack.commit;
  const high = pack.skills.filter((s) => s.risk === 'high' || s.risk === 'critical').length;

  return (
    <>
      <S.Head>
        <ButtonLink size="sm" to="/skills" search={{ tab: 'packs' }}>
          <ArrowLeft aria-hidden />
          {t('skills.tabs.packs')}
        </ButtonLink>
        <PackPicture id={pack.id} size={40} />
        <div>
          <h2>{pack.name}</h2>
          <a href={commitUrl(pack, commit)} target="_blank" rel="noreferrer">
            {pack.repo} · {commit.slice(0, 7)}
          </a>
        </div>
        <S.Actions>
          <Button size="sm" onClick={() => setSample(true)}>
            <Eye aria-hidden />
            {t('skills.packs.sample.open')}
          </Button>
        </S.Actions>
      </S.Head>
      <S.About>
        <p>{inLanguage(pack.about, i18n.language)}</p>
        <Badge>{pack.license}</Badge>
        <Badge>{t('skills.count', { count: pack.skills.length })}</Badge>
        <Badge tone={high ? 'warning' : 'accent'}>
          {high ? t('skills.packs.flagged', { count: high }) : t('skills.packs.clean')}
        </Badge>
        {pack.off && <Badge tone="warning">{t('skills.packs.off')}</Badge>}
      </S.About>
      {pack.needs && (
        <Note>
          <Wrench aria-hidden size={18} />
          <span>{inLanguage(pack.needs, i18n.language)}</span>
        </Note>
      )}
      <Note>
        <ShieldCheck aria-hidden size={18} />
        <span>
          {t('skills.packs.review', {
            reviewer: pack.reviewer,
            date: formatDate(pack.reviewed_at),
          })}
        </span>
      </Note>
      {pack.installed && <PackSkills pack={pack} />}
      <PackChoose key={pack.here.length} pack={pack} />
      <ViaMcp tools={['install_skill_pack', 'allow_skill']} />
      {sample && <PackSample pack={pack} onClose={() => setSample(false)} />}
    </>
  );
}
