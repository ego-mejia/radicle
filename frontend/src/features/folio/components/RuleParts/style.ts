import styled from 'styled-components';

export const Parts = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.lg};
`;

export const Pattern = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.xs};
  padding: ${({ theme }) => theme.space.md};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface2};

  small,
  p {
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  ul {
    display: grid;
    gap: ${({ theme }) => theme.space.xs};
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    gap: ${({ theme }) => theme.space.sm};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  a {
    flex: none;
    font-family: ${({ theme }) => theme.fonts.mono};
  }
`;

export const Part = styled.div`
  max-width: 72ch;

  h3 {
    margin: 0 0 4px;
    font-size: ${({ theme }) => theme.fontSize.md};
  }

  p {
    margin: 0;
    white-space: pre-line;
  }
`;
