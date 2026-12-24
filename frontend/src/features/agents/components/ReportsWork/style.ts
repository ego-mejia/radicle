import styled from 'styled-components';

export { Card } from '../WritingWork/style';

export const Write = styled.div`
  margin-left: auto;
`;

export const Cards = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  align-items: start;
  gap: ${({ theme }) => theme.space.lg};

  @media (max-width: 860px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Column = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.lg};
`;

export const Tickets = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${({ theme }) => theme.space.md};
  }

  a {
    min-width: 0;
    color: ${({ theme }) => theme.color.text};
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }

  a span {
    color: ${({ theme }) => theme.color.textMuted};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
