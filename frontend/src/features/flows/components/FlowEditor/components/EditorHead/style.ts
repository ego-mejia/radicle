import styled from 'styled-components';

export const State = styled.span`
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  /* As tall as with its buttons, so the board below stays put when they come and go. */
  min-height: 28px;
`;

export const Problem = styled.span`
  color: ${({ theme }) => theme.color.danger};
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};
`;
