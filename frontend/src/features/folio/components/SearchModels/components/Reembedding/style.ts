import styled from 'styled-components';

export const Progress = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xs};
  padding: ${({ theme }) => theme.space.md};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};

  div:first-child {
    display: flex;
    gap: ${({ theme }) => theme.space.sm};
    align-items: baseline;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;
