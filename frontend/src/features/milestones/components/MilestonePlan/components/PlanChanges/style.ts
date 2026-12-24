import styled from 'styled-components';

export const Same = styled.details`
  margin: ${({ theme }) => theme.space.sm} 0;

  summary {
    padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};
    border-radius: ${({ theme }) => theme.radius.md};
    background: ${({ theme }) => theme.color.surface2};
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    cursor: pointer;
  }
`;
