import { useTranslation } from 'react-i18next';
import type { Project } from '../../../../services/api/types';
import { toggleKey } from '../../lib/projects';
import * as S from './style';

type Props = {
  projects: Project[];
  /** Chosen keys; empty means Todos. */
  selected: string[];
  tones: Map<string, string>;
  /** The new URL value; undefined is Todos. */
  onChange: (p: string | undefined) => void;
};

/** Todos, or one or several projects (RAD-187). */
export function ProjectPicker({ projects, selected, tones, onChange }: Props) {
  const { t } = useTranslation();
  const keys = projects.map((p) => p.key);
  const all = selected.length === 0;
  return (
    <S.Row role="group" aria-label={t('planning.projects')} data-tour="planning.projects">
      <S.Label>{t('planning.projects')}</S.Label>
      <S.Chip type="button" aria-pressed={all} onClick={() => onChange(undefined)}>
        {t('planning.all')}
      </S.Chip>
      {projects.map((p) => (
        <S.Chip
          key={p.key}
          type="button"
          aria-pressed={!all && selected.includes(p.key)}
          onClick={() => onChange(toggleKey(selected, p.key, keys))}
        >
          <S.Dot $tone={tones.get(p.key)} aria-hidden />
          <S.Key>{p.key}</S.Key>
          {p.name}
        </S.Chip>
      ))}
    </S.Row>
  );
}
