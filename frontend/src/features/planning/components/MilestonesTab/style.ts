import styled from 'styled-components';

export { Dot, Project, Table } from '../SprintsTab/style';

export const Row = styled.tr<{ $closed?: boolean }>`
  opacity: ${({ $closed }) => ($closed ? 0.6 : 1)};
`;

export const Progress = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Bar = styled.span`
  display: inline-block;
  width: 96px;
  height: 6px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  overflow: hidden;
`;

export const Fill = styled.span<{ $percent: number }>`
  display: block;
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: ${({ theme }) => theme.color.catDone};
`;

export const Forecast = styled.td<{ $risk: boolean }>`
  color: ${({ theme, $risk }) => ($risk ? theme.color.warning : theme.color.textMuted)};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
