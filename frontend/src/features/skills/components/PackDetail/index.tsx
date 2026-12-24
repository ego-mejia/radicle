import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Eye, Trash2, Wrench, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useMe } from '../../../../hooks/useMe';
import { fetchSkillPack, packKeys } from '../../../../services/api/skillPacks';
import { Note } from '../../../agents/views/AgentsView/style';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { useLinkedPack } from '../../hooks/useLinkedPack';
import { usePackActions } from '../../hooks/usePackActions';
import { commitUrl, inLanguage, isUnsure, SAMPLES } from '../../lib/packs';
import { PackChoose } from '../PackChoose';
import { PackLicense } from '../PackLicense';
import { PackPicture } from '../PackPicture';
import { PackReading } from '../PackReading';
import { PackReview } from '../PackReview';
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
    refetchInterval: ({ state }) => (state.data?.link?.state === 'reading' ? 1500 : false),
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
  const { forget } = useLinkedPack();
  const [open, setOpen] = useState<'sample' | 'uninstall' | null>(null);
  const commit = pack.installed?.commit ?? pack.commit;
  const high = pack.skills.filter((s) => s.risk === 'high' || s.risk === 'critical').length;
  const { link } = pack;
  const ready = !link || link.state === 'ready';
  // Where it is: owner/name/folder, its branch when the link has one, and the commit.
  const branch = link && link.ref !== 'HEAD' && !commit.startsWith(link.ref) && link.ref;
  const where = [
    [pack.repo, link?.folder].filter(Boolean).join('/'),
    branch,
    commit.slice(0, 7),
  ].filter(Boolean);

  return (
    <>
      <S.Head>
        <ButtonLink size="sm" to="/skills" search={{ tab: 'packs' }}>
          <ArrowLeft aria-hidden />
          {t('skills.tabs.packs')}
        </ButtonLink>
        <PackPicture pack={pack} size={40} />
        <div>
          <h2>{pack.name}</h2>
          <a href={commitUrl(pack, commit)} target="_blank" rel="noreferrer">
            {where.join(' · ')}
          </a>
        </div>
        <S.Actions>
          {SAMPLES[pack.id] && (
            <Button size="sm" onClick={() => setOpen('sample')}>
              <Eye aria-hidden />
              {t('skills.packs.sample.open')}
            </Button>
          )}
          {admin && link && !pack.installed && (
            <Button
              size="sm"
              variant="ghost"
              disabled={forget.isPending}
              onClick={() => forget.mutate(pack)}
            >
              <X aria-hidden />
              {t('skills.link.forget')}
            </Button>
          )}
          {admin && pack.installed && (
            <Button size="sm" variant="ghost" onClick={() => setOpen('uninstall')}>
              <Trash2 aria-hidden />
              {t('skills.packs.uninstall')}
            </Button>
          )}
        </S.Actions>
      </S.Head>
      {ready ? (
        <S.About>
          <p>{inLanguage(pack.about, i18n.language)}</p>
          <PackLicense license={pack.license} />
          <Badge>{t('skills.count', { count: pack.skills.length })}</Badge>
          {(high > 0 || !pack.skills.some((s) => isUnsure(s.risk))) && (
            <Badge tone={high ? 'warning' : 'accent'}>
              {high ? t('skills.packs.flagged', { count: high }) : t('skills.packs.clean')}
            </Badge>
          )}
          {pack.off && <Badge tone="warning">{t('skills.packs.off')}</Badge>}
        </S.About>
      ) : (
        <PackReading link={link} admin={admin} />
      )}
      {pack.needs && (
        <Note>
          <Wrench aria-hidden size={18} />
          <span>{inLanguage(pack.needs, i18n.language)}</span>
        </Note>
      )}
      {ready && <PackReview pack={pack} admin={admin} />}
      {pack.installed && (
        <>
          {admin && <PackUpdate pack={pack} />}
          <PackSkills pack={pack} />
        </>
      )}
      {ready && <PackChoose key={`${pack.commit}${pack.here.length}`} pack={pack} />}
      <ViaMcp
        tools={[
          ...(link ? ['add_skill_pack'] : []),
          'install_skill_pack',
          'update_skill_pack',
          'allow_skill',
        ]}
      />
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
