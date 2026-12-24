import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Cards = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  align-items: start;
  gap: ${({ theme }) => theme.space.lg};

  @media (max-width: 860px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Card = styled.section`
  display: grid;
  gap: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  h3,
  > p {
    margin: 0;
  }

  h3 {
    font-size: ${({ theme }) => theme.fontSize.md};
  }

  > a {
    justify-self: start;
    ${accentLink}
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;
