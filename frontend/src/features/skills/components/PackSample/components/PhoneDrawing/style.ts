import styled from 'styled-components';

export const Drawing = styled.svg`
  display: block;
  width: 100%;
  max-height: 190px;
  margin-bottom: ${({ theme }) => theme.space.sm};
`;

export const Screen = styled.rect`
  fill: ${({ theme }) => theme.color.surface2};
  stroke: ${({ theme }) => theme.color.border};
  stroke-width: 2;
`;

export const Ink = styled.rect`
  fill: ${({ theme }) => theme.color.text};
`;

export const Line = styled.rect`
  fill: ${({ theme }) => theme.color.textMuted};
  opacity: 0.45;
`;

export const Fill = styled.rect`
  fill: ${({ theme }) => theme.color.accentFill};
`;

export const Edge = styled.path`
  stroke: ${({ theme }) => theme.color.danger};
  stroke-width: 2;
  stroke-dasharray: 4 4;
`;
