import styled, { css } from 'styled-components';
import type { Theme } from '../../../../../styles/theme';
import type { BranchStage } from '../../../types';

type Stage = BranchStage | 'merged';

const soft = (color: string, surface: string) => css`
  background: color-mix(in srgb, ${color} 14%, ${surface});
  color: ${color};
`;

const colors = ({ color }: Theme, stage: Stage) => {
  switch (stage) {
    case 'merged':
      return css`
        background: ${color.accentFill};
        color: ${color.onAccent};
      `;
    case 'ready':
      return css`
        border-color: ${color.accent};
        background: ${color.accentSoft};
        color: ${color.accentText};
      `;
    case 'review':
      return soft(color.violet, color.surface);
    case 'tests':
      return soft(color.info, color.surface);
    case 'dev':
      return css`
        background: ${color.accentSoft};
        color: ${color.accentText};
      `;
    default:
      return css`
        background: ${color.surface2};
        color: ${color.textMuted};
      `;
  }
};

export const Chip = styled.span<{ $stage: Stage }>`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 20px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: ${({ theme }) => theme.radius.full};
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 700;
  white-space: nowrap;
  ${({ theme, $stage }) => colors(theme, $stage)}

  svg {
    width: 12px;
    height: 12px;
  }
`;
