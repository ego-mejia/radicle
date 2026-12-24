import { Link } from '@tanstack/react-router';
import { Download, Eye } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { useMe } from '../../../../hooks/useMe';
import type { SkillPack } from '../../../../services/api/skillPacks';
import { usePackActions } from '../../hooks/usePackActions';
import { inLanguage, kindsOf } from '../../lib/packs';
import { KindIcon } from '../KindIcon';
import { PackPicture } from '../PackPicture';
import { PackSample } from '../PackSample';
import * as S from './style';

/** One package of the gallery: whose it is, what it is for, and installing it whole. */
export function PackCard({ pack }: { pack: SkillPack }) {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const [sample, setSample] = useState(false);
  const { install } = usePackActions(pack);
  const search = { tab: 'packs', pack: pack.id };
  const here = pack.installed;
  return (
    <S.Card aria-label={pack.name}>
      <S.Head>
        <PackPicture id={pack.id} />
        <div>
          <Link to="/skills" search={search}>
            {pack.name}
          </Link>
          <code>{pack.repo}</code>
        </div>
      </S.Head>
      <p>{inLanguage(pack.about, i18n.language)}</p>
      <S.Row>
        <Badge>{pack.license}</Badge>
        <span>{t('skills.count', { count: pack.skills.length })}</span>
        {pack.off && <Badge tone="warning">{t('skills.packs.off')}</Badge>}
      </S.Row>
      <S.Row>
        {kindsOf(pack.skills).map((k) => (
          <KindIcon key={k.kind} {...k} />
        ))}
      </S.Row>
      <S.Foot>
        {here ? (
          <>
            <Badge tone="accent">{t('skills.packs.isInstalled')}</Badge>
            <ButtonLink size="sm" to="/skills" search={search}>
              {t('skills.packs.seeSkills')}
            </ButtonLink>
          </>
        ) : me.is_instance_admin ? (
          <Button
            size="sm"
            variant="primary"
            disabled={install.isPending}
            onClick={() => install.mutate(undefined)}
          >
            <Download aria-hidden />
            {install.isPending ? t('skills.packs.downloading') : t('skills.packs.install')}
          </Button>
        ) : (
          <ButtonLink size="sm" to="/skills" search={search}>
            {t('skills.packs.seeSkills')}
          </ButtonLink>
        )}
        <Button size="sm" variant="ghost" onClick={() => setSample(true)}>
          <Eye aria-hidden />
          {t('skills.packs.sample.open')}
        </Button>
      </S.Foot>
      {sample && <PackSample pack={pack} onClose={() => setSample(false)} />}
    </S.Card>
  );
}
