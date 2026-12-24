import styled from 'styled-components';

export { Card } from '../WritingWork/style';

export const Write = styled.div`
  margin-left: auto;
`;

export const Column = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.lg};
`;
