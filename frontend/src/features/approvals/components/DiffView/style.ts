import styled from 'styled-components';
import type { DiffLine } from '../../../../lib/diff';

export const Diff = styled.pre`
  margin: 0;
  padding: ${({ theme }) => theme.space.sm} 0;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 60vh;
  overflow-y: auto;
`;

export const Line = styled.div<{ $kind: DiffLine['kind'] }>`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};
  padding: 0 ${({ theme }) => theme.space.md};
  background: ${({ theme, $kind }) =>
    $kind === 'added'
      ? theme.color.accentSoft
      : $kind === 'removed'
        ? theme.color.surface2
        : 'none'};
  color: ${({ theme, $kind }) => ($kind === 'removed' ? theme.color.danger : theme.color.text)};
  text-decoration: ${({ $kind }) => ($kind === 'removed' ? 'line-through' : 'none')};

  span {
    flex-shrink: 0;
    width: 1ch;
    color: ${({ theme }) => theme.color.textMuted};
    text-decoration: none;
  }
`;
