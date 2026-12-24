import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
`;

export const Row = styled.div`
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  gap: ${({ theme }) => theme.space.sm};
  align-items: center;
`;

export const Add = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  padding: 6px 8px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.md};
  background: none;
  font: inherit;
  ${accentLink}
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.color.surface2};
  }

  svg {
    width: 16px;
    height: 16px;
  }
`;
