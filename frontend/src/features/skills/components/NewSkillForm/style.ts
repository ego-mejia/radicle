import styled from 'styled-components';

export const Form = styled.form`
  display: grid;
  grid-template-columns: 1fr 2fr 1fr auto;
  align-items: start;
  gap: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  > :last-child:not(div) {
    grid-column: 1 / -1;
  }

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

export const Buttons = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};
  padding-top: 22px;

  @media (max-width: 900px) {
    padding-top: 0;
  }
`;
