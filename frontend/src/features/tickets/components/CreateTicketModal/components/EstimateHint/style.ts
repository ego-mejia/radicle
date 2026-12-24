import styled from 'styled-components';

export const Hint = styled.p`
  margin: 0;
  padding: ${({ theme }) => `${theme.space.sm} ${theme.space.md}`};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.accentSoft};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
