import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { fetchPackChanges, type SkillPackDetail } from '../../../../services/api/skillPacks';
import { usePackActions } from '../../hooks/usePackActions';
import { compareUrl } from '../../lib/packs';
import * as S from './style';

const TONE = { new: 'accent', changed: 'warning', gone: 'neutral' } as const;

/** Looks at the repository when asked, shows what changed, and sends it to To approve. */
export function PackUpdate({ pack }: { pack: SkillPackDetail }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const { update } = usePackActions(pack);
  const look = useMutation({
    mutationFn: () => fetchPackChanges(pack.id),
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const found = look.data;
  const send = found?.skills.filter((s) => s.action !== 'gone').length ?? 0;
  const waiting = pack.installed?.waiting ?? 0;
  const go = () =>
    found &&
    update.mutate(found.commit, {
      onSuccess: () => {
        look.reset();
        toast(t('skills.packs.update.sent', { count: send }));
      },
    });

  return (
    <S.Update aria-label={t('skills.packs.update.title')}>
      <S.Line>
        <Button size="sm" disabled={look.isPending} onClick={() => look.mutate()}>
          <RefreshCw aria-hidden />
          {t(look.isPending ? 'skills.packs.update.looking' : 'skills.packs.update.look')}
        </Button>
        {waiting > 0 && (
          <Link to="/approvals">{t('skills.packs.update.waiting', { count: waiting })}</Link>
        )}
        {found && found.skills.length === 0 && <span>{t('skills.packs.update.none')}</span>}
      </S.Line>
      {found && found.skills.length > 0 && (
        <>
          <ul>
            {found.skills.map((s) => (
              <li key={s.slug}>
                <Badge tone={TONE[s.action as keyof typeof TONE] ?? 'neutral'}>
                  {t(`skills.packs.update.${s.action}`)}
                </Badge>
                <code>{s.slug}</code>
                <small>{s.files.join(', ')}</small>
              </li>
            ))}
          </ul>
          <S.Line>
            {send > 0 && (
              <Button variant="primary" size="sm" disabled={update.isPending} onClick={go}>
                {t(update.isPending ? 'skills.packs.downloading' : 'skills.packs.update.send')}
              </Button>
            )}
            <a href={compareUrl(pack, found.since, found.commit)} target="_blank" rel="noreferrer">
              {t('skills.packs.update.compare')}
            </a>
            <span>{t('skills.packs.update.how')}</span>
          </S.Line>
        </>
      )}
    </S.Update>
  );
}
