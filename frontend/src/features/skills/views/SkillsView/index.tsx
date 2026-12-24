import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { fetchSkills, skillKeys } from '../../../../services/api/skills';
import { ImportButton } from '../../../agents/components/ImportButton';
import { NewSkillForm } from '../../components/NewSkillForm';
import { SkillList } from '../../components/SkillList';
import { skillState, type SkillState } from '../../lib/status';
import * as S from './style';

/** /skills: the catalog of this instance (ui.md, Skills). */
export function SkillsView() {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const { data: skills, isPending } = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });

  if (isPending) return <PageSpinner />;
  const all = skills ?? [];
  const count = (s: SkillState) => all.filter((k) => skillState(k) === s).length;

  return (
    <S.Page>
      <PageTitle
        title={t('skills.title')}
        subtitle={[
          t('skills.intro'),
          t('skills.count', { count: all.length }),
          t('skills.inUse', { count: count('ok') }),
          t('skills.toApprove', { count: count('review') }),
        ].join(' · ')}
        actions={
          <S.Actions>
            <ImportButton />
            <Button variant="primary" onClick={() => setAdding(true)} disabled={adding}>
              <Plus aria-hidden />
              {t('skills.new.title')}
            </Button>
          </S.Actions>
        }
      />
      {adding && <NewSkillForm onClose={() => setAdding(false)} />}
      <SkillList skills={all} />
    </S.Page>
  );
}
