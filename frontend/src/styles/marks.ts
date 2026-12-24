import { css } from 'styled-components';

/** Accent text that acts as a link (ADR 0053): ink on light surfaces and lime on dark, with a
 * lime underline, so a light screen never shows lime text on white. */
export const accentLink = css`
  color: ${({ theme }) => theme.color.accentText};
  text-decoration: underline;
  text-decoration-color: ${({ theme }) => theme.color.accent};
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
`;
