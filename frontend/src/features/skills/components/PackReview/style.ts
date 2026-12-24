import styled from 'styled-components';
import { Note } from '../../../agents/views/AgentsView/style';

export const Notes = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
`;

export const Missing = styled(Note).attrs({ as: 'div' })`
  align-items: flex-start;

  > svg {
    margin-top: 1px;
    color: ${({ theme }) => theme.color.warning};
  }

  > div {
    min-width: 0;
  }

  p {
    margin: 0;
  }
`;

export const Command = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  flex-wrap: wrap;
  margin-top: ${({ theme }) => theme.space.sm};

  code {
    padding: 4px 10px;
    border-radius: ${({ theme }) => theme.radius.sm};
    background: ${({ theme }) => theme.color.surface};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    overflow-wrap: anywhere;
  }
`;
