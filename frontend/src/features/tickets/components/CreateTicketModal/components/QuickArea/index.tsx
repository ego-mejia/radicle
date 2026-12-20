import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { FormError } from '../../../../../../components/ui/Field';
import { Input } from '../../../../../../components/ui/Input';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { createArea, projectKeys } from '../../../../../../services/api/projects';
import { AREA_COLORS } from '../../../../../../styles/theme';
import { ColorPicker } from '../../../../../projects/components/AreaDrafts/components/ColorPicker';
import { AreaIconPicker } from '../../../../../settings/components/AreaIconPicker';
import * as S from './style';

type Props = { project: string; onCreated: (name: string) => void };

/** Name, icon and color for a project's first area, created without leaving the ticket form. */
export function QuickArea({ project, onCreated }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(AREA_COLORS.lime);
  const [icon, setIcon] = useState<string | null>(null);
  const label = name.trim() || t('projects.areas.unnamed');
  const mutation = useMutation({
    mutationFn: () => createArea(project, { name: name.trim(), color, icon }),
    onSuccess: async () => {
      // The ticket form takes its area options from the project's screen.
      await queryClient.invalidateQueries({ queryKey: ['schema', project.toUpperCase()] });
      await queryClient.invalidateQueries({ queryKey: projectKeys.all });
      onCreated(name.trim());
    },
  });
  const add = () => {
    if (name.trim()) mutation.mutate();
  };

  return (
    <>
      <S.Row>
        <AreaIconPicker area={label} icon={icon} color={color} onPick={setIcon} />
        <ColorPicker area={label} color={color} onPick={setColor} />
        <Input
          value={name}
          aria-label={t('projects.areas.name')}
          placeholder={t('create.setup.noArea.placeholder')}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the area instead of sending the ticket form around it.
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" onClick={add} disabled={!name.trim() || mutation.isPending}>
          {t('create.setup.noArea.add')}
        </Button>
      </S.Row>
      <FormError>{mutation.error ? errorMessage(mutation.error) : null}</FormError>
    </>
  );
}
