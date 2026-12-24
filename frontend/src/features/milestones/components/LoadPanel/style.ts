import styled from 'styled-components';

export const Panel = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.lg};
  /* A long title must not push the page sideways. */
  grid-template-columns: minmax(0, 1fr);
`;

export const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.space.sm};

  p {
    flex: 1 1 260px;
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
