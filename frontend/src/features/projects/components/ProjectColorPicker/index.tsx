import { Check } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../components/ui/Field';
import { ProjectKey } from '../../../../components/ui/Badge';
import { PROJECT_COLOR_NAMES, type ProjectColorName } from '../../../../styles/theme';
import * as S from './style';

type Props = {
  projectKey: string;
  value: ProjectColorName;
  onChange: (color: ProjectColorName) => void;
  disabled?: boolean;
};

/** The palette of project colors (RAD-207), with the project's key as it will look. */
export function ProjectColorPicker({ projectKey, value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const name = useId();
  return (
    <Field label={t('projects.color')} hint={t('projects.colorHint')} group>
      <S.Row>
        {PROJECT_COLOR_NAMES.map((color) => (
          <S.Choice key={color} $color={color} title={t(`projects.areas.colors.${color}`)}>
            <input
              type="radio"
              name={name}
              checked={color === value}
              disabled={disabled}
              onChange={() => onChange(color)}
              aria-label={t(`projects.areas.colors.${color}`)}
            />
            <Check aria-hidden />
          </S.Choice>
        ))}
        <ProjectKey color={value}>{projectKey}</ProjectKey>
      </S.Row>
    </Field>
  );
}
