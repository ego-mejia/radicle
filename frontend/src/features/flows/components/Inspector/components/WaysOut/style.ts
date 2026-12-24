import styled from 'styled-components';

export const Way = styled.div`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;

  > button {
    justify-content: flex-start;
  }
`;

export const Named = styled.div`
  display: flex;
  gap: 4px;
  align-items: center;
`;
