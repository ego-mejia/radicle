import styled from 'styled-components';

/** Top right of the card, over the cover when there is one. */
export const Corner = styled.div`
  position: absolute;
  top: ${({ theme }) => theme.space.md};
  right: ${({ theme }) => theme.space.md};
`;
