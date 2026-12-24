import styled from 'styled-components';

export { Board, Frame } from '../../../flows/components/FlowEditor/style';
export { Group, Muted, Side } from '../../../flows/components/Inspector/style';

export const Bar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};
  align-items: center;

  select {
    width: auto;
    max-width: 100%;
  }

  > :last-child:not(:first-child) {
    margin-left: auto;
  }

  @media (max-width: 560px) {
    > * {
      flex: 1 1 100%;
    }
  }
`;

/** As tall as what is left of the window, so the map needs no page scroll. */
export const Space = styled.div`
  display: flex;
  height: calc(100vh - 330px);
  min-height: 460px;

  > * {
    width: 100%;
  }

  @media (max-width: 900px) {
    height: auto;
  }
`;

export const List = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Item = styled.li`
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  padding: 7px 6px 8px 10px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  cursor: grab;

  > span:nth-child(2) {
    grid-row: 2;
    font-size: ${({ theme }) => theme.fontSize.md};
    font-weight: 600;
    line-height: 1.3;
  }

  > button {
    grid-row: 1 / 3;
    grid-column: 2;
  }
`;
