import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Similar = styled.section`
  display: grid;
  gap: ${({ theme }) => theme.space.sm};
  min-width: 0;

  h2 {
    margin: 0;
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.lg};
    font-weight: 800;
  }

  > small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};

    a {
      ${accentLink}
    }
  }
`;

export const List = styled.ul`
  margin: 0;
  padding: 0;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  list-style: none;
`;
