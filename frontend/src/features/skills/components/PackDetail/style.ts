import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Head = styled.header`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  flex-wrap: wrap;

  > div {
    min-width: 0;
  }

  h2 {
    margin: 0;
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.xl};
    font-weight: 800;
  }

  h2 + a {
    ${accentLink}
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    overflow-wrap: anywhere;
  }
`;

export const Actions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};
  margin-left: auto;
`;

export const About = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  flex-wrap: wrap;

  p {
    margin: 0 ${({ theme }) => theme.space.sm} 0 0;
  }
`;
