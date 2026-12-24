import styled from 'styled-components';

export const List = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  padding: 0;
  list-style: none;

  a {
    display: grid;
    justify-items: start;
    gap: ${({ theme }) => theme.space.xs};
    padding: ${({ theme }) => theme.space.md};
    border: 1px solid ${({ theme }) => theme.color.border};
    border-radius: ${({ theme }) => theme.radius.md};
    color: ${({ theme }) => theme.color.text};
    text-decoration: none;
  }

  a:hover {
    border-color: ${({ theme }) => theme.color.textMuted};
  }

  p {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
