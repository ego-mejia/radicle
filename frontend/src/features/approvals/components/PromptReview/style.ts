import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Detail = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  min-width: 0;

  > h3 {
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
  }

  > a {
    align-self: flex-start;
    ${accentLink}
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;

export const Head = styled.header`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.space.md};
  flex-wrap: wrap;

  > div:first-child {
    flex: 1 1 260px;
    min-width: 0;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.xs};
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  h2 {
    margin: 2px 0 0;
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.xl};
    font-weight: 800;
  }

  p {
    margin: 4px 0 0;
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

/** One file of a skill, folded unless it is the first. */
export const File = styled.details`
  min-width: 0;

  summary {
    width: fit-content;
    margin-bottom: 6px;
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
    cursor: pointer;
  }
`;
