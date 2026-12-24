import { Link } from '@tanstack/react-router';
import { Download, Eye } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { useMe } from '../../../../hooks/useMe';
import type { SkillPack } from '../../../../services/api/skillPacks';
import { usePackActions } from '../../hooks/usePackActions';
import { inLanguage, kindsOf, SAMPLES } from '../../lib/packs';
import { KindIcon } from '../KindIcon';
import { PackLicense } from '../PackLicense';
import { PackPicture } from '../PackPicture';
import { PackSample } from '../PackSample';
import * as S from './style';

/** One package of the gallery: whose it is, what it is for, and installing it whole. One added
 * with a link is looked at first, on its page. */
export function PackCard({ pack }: { pack: SkillPack }) {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const [sample, setSample] = useState(false);
  const { install } = usePackActions(pack);
  const search = { tab: 'packs', pack: pack.id };
  const { installed: here, link } = pack;
  return (
    <S.Card aria-label={pack.name}>
      <S.Head>
        <PackPicture pack={pack} />
        <div>
          <Link to="/skills" search={search}>
            {pack.name}
          </Link>
          <code>{[pack.repo, link?.folder].filter(Boolean).join('/')}</code>
        </div>
      </S.Head>
      <p>{inLanguage(pack.about, i18n.language)}</p>
      <S.Row>
        {!link || link.state === 'ready' ? (
          <>
            <PackLicense license={pack.license} />
            <span>{t('skills.count', { count: pack.skills.length })}</span>
          </>
        ) : link.state === 'failed' ? (
          <Badge tone="warning">{t('skills.link.failed')}</Badge>
        ) : (
          <span>{t('skills.link.reading')}</span>
        )}
        {link && <Badge>{t('skills.link.added')}</Badge>}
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
        ) : me.is_instance_admin && !link ? (
          <Button
            size="sm"
            variant="primary"
            disabled={install.isPending}
            onClick={() => install.mutate({})}
          >
            <Download aria-hidden />
            {install.isPending ? t('skills.packs.downloading') : t('skills.packs.install')}
          </Button>
        ) : (
          <ButtonLink size="sm" to="/skills" search={search}>
            {t('skills.packs.seeSkills')}
          </ButtonLink>
        )}
        {SAMPLES[pack.id] && (
          <Button size="sm" variant="ghost" onClick={() => setSample(true)}>
            <Eye aria-hidden />
            {t('skills.packs.sample.open')}
          </Button>
        )}
      </S.Foot>
      {sample && <PackSample pack={pack} onClose={() => setSample(false)} />}
    </S.Card>
  );
}
