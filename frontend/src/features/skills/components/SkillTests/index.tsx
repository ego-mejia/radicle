import { FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useToast } from '../../../../hooks/useToast';
import { relativeTime } from '../../../../lib/format';
import type { SkillVersionDetail } from '../../../../services/api/skills';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import * as S from './style';

/** The last run of the skill's cases, as the user's Claude sent it, with its console. */
export function SkillTests({ slug, version }: { slug: string; version: SkillVersionDetail }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { tests_passed: passed, tests_total: total } = version;
  const ask = () =>
    void navigator.clipboard
      ?.writeText(t('skills.tests.ask', { slug, n: version.number }))
      .then(() => toast(t('skills.tests.copied')));
  return (
    <S.Box>
      {total === null || passed === null ? (
        <S.Muted>{t('skills.tests.none', { n: version.number })}</S.Muted>
      ) : (
        <S.Score>
          <b>
            {passed}/{total}
          </b>
          <S.Bar aria-hidden>
            {Array.from({ length: total }, (_, i) => (
              <i key={i} data-ok={i < passed} />
            ))}
          </S.Bar>
          <small>
            {t('skills.tests.ran', {
              n: version.number,
              when: relativeTime(version.tested_at ?? version.created_at),
            })}
          </small>
        </S.Score>
      )}
      {version.test_log && (
        <S.Console aria-label={t('skills.tests.console')}>{version.test_log}</S.Console>
      )}
      <S.Foot>
        <Button size="sm" onClick={ask}>
          <FlaskConical aria-hidden />
          {t('skills.tests.run')}
        </Button>
        <ViaMcp tools={[`run_skill_test ${slug}`]} />
      </S.Foot>
    </S.Box>
  );
}
