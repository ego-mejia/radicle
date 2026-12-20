import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AREA_COLORS, type AreaColorName } from '../../../../../../styles/theme';
import * as S from './style';

type Props = { area: string; color: string; onPick: (color: string) => void };

/** A dot in the area's color that opens the area palette. */
export function ColorPicker({ area, color, onPick }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const names = Object.keys(AREA_COLORS) as AreaColorName[];
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <S.Trigger type="button" aria-label={t('projects.areas.color', { name: area })}>
          <S.Dot $color={color} />
        </S.Trigger>
      </Popover.Trigger>
      <Popover.Portal>
        <S.Content align="start" sideOffset={4}>
          <S.Grid role="listbox" aria-label={t('projects.areas.color', { name: area })}>
            {names.map((name) => (
              <S.Choice
                key={name}
                type="button"
                role="option"
                aria-selected={AREA_COLORS[name] === color}
                aria-label={t(`projects.areas.colors.${name}`)}
                title={t(`projects.areas.colors.${name}`)}
                $color={AREA_COLORS[name]}
                $active={AREA_COLORS[name] === color}
                onClick={() => {
                  setOpen(false);
                  onPick(AREA_COLORS[name]);
                }}
              />
            ))}
          </S.Grid>
        </S.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
