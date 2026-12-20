import styled from 'styled-components';

export const Line = styled.p`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};
  margin: ${({ theme }) => theme.space.md} 0 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};

  code {
    padding: 0 5px;
    border: 1px solid ${({ theme }) => theme.color.border};
    border-radius: 5px;
    background: ${({ theme }) => theme.color.surface2};
    color: ${({ theme }) => theme.color.text};
    font-family: ${({ theme }) => theme.fonts.mono};
  }
`;
