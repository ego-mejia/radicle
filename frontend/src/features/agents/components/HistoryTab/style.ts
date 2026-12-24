import styled from 'styled-components';

export const History = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.md};

  ul {
    margin: 0;
    padding: 0;
    border: 1px solid ${({ theme }) => theme.color.border};
    border-radius: ${({ theme }) => theme.radius.lg};
    background: ${({ theme }) => theme.color.surface};
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: ${({ theme }) => theme.space.md};
    padding: ${({ theme }) => `${theme.space.md} 14px`};
  }

  li + li {
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  li > svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.textMuted};
  }

  a {
    color: ${({ theme }) => theme.color.text};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  @media (max-width: 520px) {
    li {
      grid-template-columns: auto minmax(0, 1fr);
    }

    small {
      grid-column: 2;
    }
  }
`;
