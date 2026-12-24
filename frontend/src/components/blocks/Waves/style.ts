import styled from 'styled-components';

export const Columns = styled.ol`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
  align-items: start;
  gap: ${({ theme }) => theme.space.md};
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Column = styled.li<{ $current?: boolean; $over?: boolean }>`
  min-width: 0;
  padding: ${({ theme }) => theme.space.md};
  border: 1px solid
    ${({ theme, $current, $over }) => ($current || $over ? theme.color.accent : theme.color.border)};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme, $over }) => ($over ? theme.color.accentSoft : theme.color.surface)};
  box-shadow: ${({ theme, $current }) =>
    $current ? `inset 0 3px 0 ${theme.color.accent}` : 'none'};
`;

export const Tickets = styled.ul`
  margin: ${({ theme }) => theme.space.sm} 0 0;
  padding: 0;
  list-style: none;

  > li {
    padding: ${({ theme }) => theme.space.sm} 0;
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  > li:last-child {
    padding-bottom: 0;
  }
`;
