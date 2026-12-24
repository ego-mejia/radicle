import styled from 'styled-components';

export { Page } from '../../../agents/views/AgentsView/style';

export const Actions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};
  flex-wrap: wrap;
`;
