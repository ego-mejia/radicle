import styled from 'styled-components';

export const Row = styled.div`
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  gap: ${({ theme }) => theme.space.sm};
  align-items: center;

  /* On a phone the button gets its own row so the name keeps room. */
  @media (max-width: 520px) {
    grid-template-columns: auto auto minmax(0, 1fr);

    > button:last-child {
      grid-column: 1 / -1;
    }
  }
`;
