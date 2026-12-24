import styled from 'styled-components';
import { Group, Side as Base } from '../Inspector/style';

export { Board, Frame, Page } from '../FlowEditor/style';
export { Actions, State } from '../FlowEditor/components/EditorHead/style';
export { Muted, Title } from '../Inspector/style';

/** On a phone its parts go around the board: what waits for you before it, the rest after. */
export const Side = styled(Base)`
  width: 340px;

  @media (max-width: 900px) {
    display: contents;
  }
`;

/** What waits for you comes first, apart from the rest. */
export const Yours = styled.div`
  padding-bottom: ${({ theme }) => theme.space.lg};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  @media (max-width: 900px) {
    order: -1;
    padding: ${({ theme }) => theme.space.lg};
  }
`;

export const Delivered = styled(Group)`
  @media (max-width: 900px) {
    padding: ${({ theme }) => `${theme.space.lg} ${theme.space.lg} 72px`};
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }
`;
