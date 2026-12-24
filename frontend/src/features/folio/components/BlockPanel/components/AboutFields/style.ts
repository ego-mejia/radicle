import styled from 'styled-components';

export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.md};

  > * {
    flex: 1 1 150px;
    min-width: 0;
  }
`;
