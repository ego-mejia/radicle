import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Update = styled.section`
  display: flex;
  flex-direction: column;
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
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space.sm};
    flex-wrap: wrap;
    padding: ${({ theme }) => `${theme.space.sm} 14px`};
  }

  li + li {
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-weight: 600;
  }

  small {
    min-width: 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    overflow-wrap: anywhere;
  }
`;

export const Line = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  flex-wrap: wrap;
  font-size: ${({ theme }) => theme.fontSize.sm};

  a {
    ${accentLink}
  }

  span {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;
