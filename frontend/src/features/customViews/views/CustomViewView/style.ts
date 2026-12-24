import styled from 'styled-components';

export { Page } from '../../../agents/views/AgentsView/style';
export { Actions } from '../CustomViewsView/style';

export const Paper = styled.div`
  padding: ${({ theme }) => theme.space.xl};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  @media (max-width: 600px) {
    padding: ${({ theme }) => theme.space.lg};
  }
`;

export const Unsaved = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  padding: ${({ theme }) => theme.space.md};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.accentSoft};
  font-size: ${({ theme }) => theme.fontSize.md};

  span {
    flex: 1;
    min-width: 160px;
  }
`;
