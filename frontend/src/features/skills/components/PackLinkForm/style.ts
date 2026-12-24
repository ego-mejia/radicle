import styled from 'styled-components';

export const Form = styled.form`
  display: grid;
  grid-template-columns: minmax(0, 520px) auto;
  align-items: start;
  gap: ${({ theme }) => theme.space.sm};

  /* Level with the field, under its label. */
  > button {
    margin-top: 22px;
    justify-self: start;
  }

  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr);

    > button {
      margin-top: 0;
    }
  }
`;
