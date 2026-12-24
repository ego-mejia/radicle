import styled, { type DefaultTheme } from 'styled-components';
import type { Tone } from '../types';

const tone = (theme: DefaultTheme, t: Tone) =>
  t === 'good' ? theme.color.green : t === 'bad' ? theme.color.danger : theme.color.text;

export const Grid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Tile = styled.li`
  display: grid;
  align-content: start;
  gap: 2px;
  padding: ${({ theme }) => theme.space.md};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};
`;

export const Label = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Value = styled.strong<{ $tone: Tone }>`
  color: ${({ theme, $tone }) => ($tone === 'bad' ? theme.color.danger : theme.color.text)};
  font-size: ${({ theme }) => theme.fontSize.xxl};
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
`;

export const Small = styled.span<{ $tone: Tone }>`
  color: ${({ theme, $tone }) => ($tone === 'neutral' ? theme.color.textMuted : tone(theme, $tone))};
  font-size: ${({ theme }) => theme.fontSize.xs};
`;
