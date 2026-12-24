import styled from 'styled-components';

export const Why = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  margin: 0;
  padding-left: 18px;
  overflow-wrap: anywhere;
`;
