import styled from 'styled-components';

export { Page } from '../../../agents/views/AgentsView/style';
export { Chip, Key, Row as Chips } from '../../../planning/components/ProjectPicker/style';

export const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: ${({ theme }) => theme.space.md};
`;

export const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};

  h2 {
    margin: 0;
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.xl};
    font-weight: 800;
  }

  p {
    margin: 0 0 4px;
    color: ${({ theme }) => theme.color.textMuted};
  }
`;
