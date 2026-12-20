import { Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Input';
import { AreaIconPicker } from '../../../settings/components/AreaIconPicker';
import { type AreaDraft, nextDraft } from '../../lib/areaDrafts';
import { ColorPicker } from './components/ColorPicker';
import * as S from './style';

type Props = { value: AreaDraft[]; onChange: (next: AreaDraft[]) => void };

/** The areas of a project being created: icon, color and name per row, add and remove. */
export function AreaDrafts({ value, onChange }: Props) {
  const { t } = useTranslation();
  const update = (id: string, patch: Partial<AreaDraft>) =>
    onChange(value.map((area) => (area.id === id ? { ...area, ...patch } : area)));
  const label = (area: AreaDraft) => area.name.trim() || t('projects.areas.unnamed');

  return (
    <S.List>
      {value.map((area) => (
        <S.Row key={area.id}>
          <AreaIconPicker
            area={label(area)}
            icon={area.icon}
            color={area.color}
            onPick={(icon) => update(area.id, { icon })}
          />
          <ColorPicker
            area={label(area)}
            color={area.color}
            onPick={(color) => update(area.id, { color })}
          />
          <Input
            value={area.name}
            aria-label={t('projects.areas.name')}
            placeholder={t('projects.areas.placeholder')}
            maxLength={60}
            onChange={(e) => update(area.id, { name: e.target.value })}
          />
          <IconButton
            label={t('projects.areas.remove', { name: label(area) })}
            onClick={() => onChange(value.filter((a) => a.id !== area.id))}
          >
            <X />
          </IconButton>
        </S.Row>
      ))}
      <S.Add type="button" onClick={() => onChange([...value, nextDraft(value)])}>
        <Plus aria-hidden />
        {t('projects.areas.add')}
      </S.Add>
    </S.List>
  );
}
