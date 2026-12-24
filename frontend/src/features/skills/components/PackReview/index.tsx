import { Copy, PackageMinus, RefreshCw, Scale, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useToast } from '../../../../hooks/useToast';
import { formatDate } from '../../../../lib/format';
import type { SkillPack } from '../../../../services/api/skillPacks';
import { Note } from '../../../agents/views/AgentsView/style';
import { useLinkedPack } from '../../hooks/useLinkedPack';
import { isUnsure } from '../../lib/packs';
import * as S from './style';

/** How SkillSpector's own page says to install it. */
const INSTALL = 'uv tool install --python 3.13 skillspector';

/** Who reviewed the package and when, or how to have it reviewed. */
export function PackReview({ pack, admin }: { pack: SkillPack; admin: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { read } = useLinkedPack();
  const left = pack.skills.filter((s) => isUnsure(s.risk)).length;
  const out = pack.link?.left_out ?? [];
  return (
    <S.Notes>
      {out.length > 0 && (
        <Note>
          <PackageMinus aria-hidden size={18} />
          <span>{t('skills.link.leftOut', { count: out.length, skills: out.join(', ') })}</span>
        </Note>
      )}
      {!pack.license && (
        <Note>
          <Scale aria-hidden size={18} />
          <span>{t('skills.link.noLicenseHelp')}</span>
        </Note>
      )}
      {pack.reviewer && (
        <Note>
          <ShieldCheck aria-hidden size={18} />
          <span>
            {t('skills.packs.review', {
              reviewer: pack.reviewer,
              date: formatDate(pack.reviewed_at),
            })}{' '}
            {left > 0 && t('skills.link.someUnreviewed', { count: left })}
          </span>
        </Note>
      )}
      {!pack.reviewer && (
        <S.Missing>
          <ShieldAlert aria-hidden size={18} />
          <div>
            <p>{t('skills.link.unreviewedHelp')}</p>
            {admin && !pack.installed && (
              <S.Command>
                <code>{INSTALL}</code>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void navigator.clipboard
                      ?.writeText(INSTALL)
                      .then(() => toast(t('skills.link.copied')))
                  }
                >
                  <Copy aria-hidden />
                  {t('skills.link.copy')}
                </Button>
                {pack.link && (
                  <Button
                    size="sm"
                    disabled={read.isPending}
                    onClick={() => pack.link && read.mutate(pack.link.url)}
                  >
                    <RefreshCw aria-hidden />
                    {t('skills.link.again')}
                  </Button>
                )}
              </S.Command>
            )}
          </div>
        </S.Missing>
      )}
    </S.Notes>
  );
}
