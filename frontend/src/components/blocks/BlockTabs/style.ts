import styled from 'styled-components';

export const Wrap = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.md};
`;

export const Panel = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.lg};
`;
