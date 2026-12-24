import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Eye, ShieldCheck, Trash2, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useMe } from '../../../../hooks/useMe';
import { formatDate } from '../../../../lib/format';
import { fetchSkillPack, packKeys } from '../../../../services/api/skillPacks';
import { Note } from '../../../agents/views/AgentsView/style';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { usePackActions } from '../../hooks/usePackActions';
import { commitUrl, inLanguage } from '../../lib/packs';
import { PackChoose } from '../PackChoose';
import { PackPicture } from '../PackPicture';
import { PackSample } from '../PackSample';
import { PackSkills } from '../PackSkills';
import { PackUpdate } from '../PackUpdate';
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
  const admin = useMe().is_instance_admin;
  const { uninstall } = usePackActions(pack);
  const [open, setOpen] = useState<'sample' | 'uninstall' | null>(null);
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
          <Button size="sm" onClick={() => setOpen('sample')}>
            <Eye aria-hidden />
            {t('skills.packs.sample.open')}
          </Button>
          {admin && pack.installed && (
            <Button size="sm" variant="ghost" onClick={() => setOpen('uninstall')}>
              <Trash2 aria-hidden />
              {t('skills.packs.uninstall')}
            </Button>
          )}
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
      {pack.installed && (
        <>
          {admin && <PackUpdate pack={pack} />}
          <PackSkills pack={pack} />
        </>
      )}
      <PackChoose key={pack.here.length} pack={pack} />
      <ViaMcp tools={['install_skill_pack', 'update_skill_pack', 'allow_skill']} />
      {open === 'sample' && <PackSample pack={pack} onClose={() => setOpen(null)} />}
      <ConfirmDialog
        open={open === 'uninstall'}
        title={t('skills.packs.uninstallTitle', { name: pack.name })}
        message={t('skills.packs.uninstallMessage', { count: pack.here.length })}
        confirmLabel={t('skills.packs.uninstall')}
        onCancel={() => setOpen(null)}
        onConfirm={() => {
          setOpen(null);
          uninstall.mutate();
        }}
      />
    </>
  );
}
