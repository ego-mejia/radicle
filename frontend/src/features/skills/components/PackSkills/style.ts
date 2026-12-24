import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const Bar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  flex-wrap: wrap;

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;

export const Rows = styled.ul`
  margin: 0;
  padding: 0;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  list-style: none;
`;

export const Row = styled.li<{ $off: boolean }>`
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr) auto;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => `${theme.space.md} 14px`};

  & + & {
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  /* Off, the row fades, but not what the review found. */
  > :not(input, div:has(details)),
  > div > :not(details) {
    opacity: ${({ $off }) => ($off ? 0.55 : 1)};
  }

  @media (max-width: 700px) {
    grid-template-columns: auto auto minmax(0, 1fr);

    > :last-child {
      grid-column: 1 / -1;
    }
  }
`;

export const What = styled.div`
  min-width: 0;

  > span {
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space.sm};
    flex-wrap: wrap;
  }

  a {
    color: ${({ theme }) => theme.color.text};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  a + a {
    ${accentLink}
    font-family: inherit;
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  p {
    margin: 2px 0 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  details {
    margin-top: 6px;
  }
`;
