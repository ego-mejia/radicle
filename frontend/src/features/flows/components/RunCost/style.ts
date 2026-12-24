import styled from 'styled-components';

export const Cost = styled.p`
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  line-height: 1.45;

  b {
    color: ${({ theme }) => theme.color.text};
    font-weight: 650;
  }
`;
