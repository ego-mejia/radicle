import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Field } from '../../../../components/ui/Field';
import { Select } from '../../../../components/ui/Input';
import { useMe } from '../../../../hooks/useMe';
import { CleanupWork } from '../CleanupWork';
import { EstimatesWork } from '../EstimatesWork';
import { ReportsWork } from '../ReportsWork';
import { RulesWork } from '../RulesWork';
import { WritingWork } from '../WritingWork';
import * as S from './style';

/** What each agent that comes with Radicle does with your own data, project by project (or
 * space by space). */
const WORK = { rayo: EstimatesWork, lupa: RulesWork, pixel: ReportsWork };
/** The ones of no project (see `lib/tabs`). */
const WHOLE = { atlas: CleanupWork, pluma: WritingWork };

export function WorkTab({ handle }: { handle: string }) {
  const { t } = useTranslation();
  const projects = useMe().projects ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const project = picked ?? projects[0]?.key;
  const Work = WORK[handle as keyof typeof WORK];

  const Whole = WHOLE[handle as keyof typeof WHOLE];

  if (Whole)
    return (
      <S.Work>
        <Whole />
      </S.Work>
    );
  if (!project) return <EmptyState plant="seed" title={t('agents.work.noProjects')} />;
  return (
    <S.Work>
      <Work
        project={project}
        picker={
          <Field label={t('create.project')}>
            <Select value={project} onChange={(e) => setPicked(e.target.value)}>
              {projects.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.key} · {p.name}
                </option>
              ))}
            </Select>
          </Field>
        }
      />
    </S.Work>
  );
}
