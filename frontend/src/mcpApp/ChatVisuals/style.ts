import styled from 'styled-components';

export const Ask = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.md};
  font-weight: 600;
`;

export const Told = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
  user-select: text;

  &:empty {
    display: none;
  }
`;
