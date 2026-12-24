import styled from 'styled-components';
import type { DiffLine } from '../../../lib/diff';

export const Wrap = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.xs};
`;

export const Sides = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.md};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Side = styled.span<{ $kind: 'added' | 'removed' }>`
  color: ${({ theme, $kind }) => ($kind === 'added' ? theme.color.green : theme.color.danger)};
  font-weight: 600;
`;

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

export const Fold = styled.button`
  display: block;
  width: 100%;
  padding: 2px ${({ theme }) => theme.space.md};
  border: 0;
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.textMuted};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.color.text};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: -2px;
  }
`;
