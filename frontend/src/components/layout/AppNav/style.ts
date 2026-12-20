import styled from 'styled-components';

/** The app's name at the top, in the title font, as in the design lab. */
export const Org = styled.a`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 6px;
  color: ${({ theme }) => theme.color.text};
  font-family: ${({ theme }) => theme.fonts.title};
  font-size: ${({ theme }) => theme.fontSize.lg};
  font-weight: 800;
  line-height: 1.15;
  text-decoration: none;

  svg {
    flex: none;
  }
`;

/** A section title that is also a link (Projects opens the list of projects). */
export const SectionLink = styled.a`
  padding: 4px 8px;
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.color.textMuted};
  text-decoration: none;

  &:hover,
  &[data-status='active'] {
    color: ${({ theme }) => theme.color.text};
  }
`;
