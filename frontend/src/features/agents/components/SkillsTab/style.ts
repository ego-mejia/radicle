import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Skills = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.lg};

  > a {
    ${accentLink}
    justify-self: start;
  }
`;

export const Top = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};

  p {
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
  }

  b {
    color: ${({ theme }) => theme.color.text};
  }
`;

export const Bar = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.md};

  > input {
    width: min(240px, 100%);
  }
`;

export const Grid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: ${({ theme }) => theme.space.md};
  margin: 0;
  padding: 0;
  list-style: none;
`;
