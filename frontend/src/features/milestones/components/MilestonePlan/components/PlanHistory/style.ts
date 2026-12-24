import styled from 'styled-components';

export const Box = styled.details`
  font-size: ${({ theme }) => theme.fontSize.sm};

  summary {
    color: ${({ theme }) => theme.color.textMuted};
    cursor: pointer;
  }

  ol {
    margin: ${({ theme }) => theme.space.sm} 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: baseline;
    gap: ${({ theme }) => theme.space.sm};
    padding: ${({ theme }) => theme.space.sm} 0;
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  li > span {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  b {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-weight: 600;
  }

  small {
    display: block;
    color: ${({ theme }) => theme.color.textMuted};
  }
`;
