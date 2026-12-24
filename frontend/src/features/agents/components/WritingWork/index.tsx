import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Feather } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AskAgent } from '../../../../components/blocks/AskAgent';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { correctionKeys, fetchCorrections } from '../../../../services/api/corrections';
import { fetchSkill, fetchSkills, type SkillDetail } from '../../../../services/api/skills';
import { CorrectionList } from '../CorrectionList';
import * as S from './style';

/** The skill Pluma teaches; the others that come with it are about how to do it. */
export const WRITING_SKILL = 'clear-writing';
const SHOWN = 8;
/** Pixel comes with it too, so with only these two your own agents do not write with it yet. */
const COME_WITH_IT: readonly string[] = ['pluma', 'pixel'];

/** Where the writing skill is: a version that waits for you, or the one agents load now. */
function Version({ skill }: { skill: SkillDetail | null }) {
  const { t } = useTranslation();
  const waits = skill?.latest?.status === 'in_review';
  const v = waits
    ? skill.latest
    : skill?.versions.find((one) => one.number === skill.approved_version);
  if (!skill || !v) return <p>{t('agents.writing.noSkill')}</p>;
  return (
    <>
      <p>
        {waits
          ? t('agents.writing.waits', { n: v.number, name: skill.name })
          : t('agents.writing.inUse', { n: v.number, name: skill.name })}
        {v.corrections > 0 && ` ${t('agents.writing.learned', { count: v.corrections })}`}
        {v.tests_total !== null &&
          v.tests_passed !== null &&
          ` ${t('agents.writing.passes', { passed: v.tests_passed, total: v.tests_total })}`}
      </p>
      {skill.agents.every((a) => COME_WITH_IT.includes(a)) && <p>{t('agents.writing.onlyOurs')}</p>}
      {!waits && (
        <Link to="/skills/$slug" params={{ slug: skill.slug }}>
          {t('agents.writing.rules')}
        </Link>
      )}
    </>
  );
}

/** What Pluma does: what people corrected lately, the version that learned from it, and asking
 * for another one (RAD-196). */
export function WritingWork() {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [asking, setAsking] = useState(false);
  const { data, error } = useQuery({ queryKey: correctionKeys.recent, queryFn: fetchCorrections });
  const { data: skill } = useQuery({
    queryKey: correctionKeys.skill(WRITING_SKILL),
    queryFn: async () => {
      const all = await fetchSkills();
      return all.some((s) => s.slug === WRITING_SKILL) ? fetchSkill(WRITING_SKILL) : null;
    },
  });

  if (error) return <p role="alert">{errorMessage(error)}</p>;
  if (!data || skill === undefined) return <PageSpinner />;
  const more = data.total - Math.min(data.items.length, SHOWN);
  return (
    <S.Cards>
      <S.Card>
        <h3>{t('agents.writing.recent')}</h3>
        {data.total === 0 ? (
          <p>{t('agents.writing.none')}</p>
        ) : (
          <CorrectionList items={data.items.slice(0, SHOWN)} />
        )}
        {more > 0 && <small>{t('agents.writing.more', { count: more })}</small>}
      </S.Card>
      <S.Card>
        <h3>{t('agents.writing.proposes')}</h3>
        <Version skill={skill} />
        <div>
          {skill?.latest?.status === 'in_review' ? (
            // One at a time: the next one starts from what you decide on this one.
            <ButtonLink variant="primary" to="/approvals">
              {t('agents.writing.review')}
            </ButtonLink>
          ) : (
            <Button variant="primary" onClick={() => setAsking(true)} disabled={data.total === 0}>
              <Feather aria-hidden />
              {t('agents.writing.ask')}
            </Button>
          )}
        </div>
      </S.Card>
      {asking && (
        <AskAgent
          title={t('agents.writing.ask')}
          intro={t('agents.writing.intro')}
          prompt={t('agents.writing.prompt')}
          note={t('agents.writing.note')}
          about={{
            value: data.total,
            label: t('agents.writing.toRead', { count: data.total }),
          }}
          estimate={data.estimate}
          onClose={() => setAsking(false)}
        />
      )}
    </S.Cards>
  );
}
