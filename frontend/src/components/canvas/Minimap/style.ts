import styled from 'styled-components';

export const Map = styled.svg`
  position: absolute;
  right: ${({ theme }) => theme.space.md};
  bottom: ${({ theme }) => theme.space.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.bg};
  cursor: pointer;

  @media (max-width: 760px) {
    display: none;
  }
`;

export const Item = styled.rect<{ $active: boolean }>`
  fill: ${({ theme, $active }) => ($active ? theme.color.accentFill : theme.color.catTodo)};
`;

export const Shown = styled.rect`
  fill: transparent;
  stroke: ${({ theme }) => theme.color.text};
  stroke-width: 1.5;
`;
