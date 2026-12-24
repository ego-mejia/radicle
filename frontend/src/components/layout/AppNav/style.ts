import styled from 'styled-components';
import { NavLink as NavLinkBase } from '../AppSidebar/style';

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

/** The Projects title with its New project button beside it. */
export const SectionHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
`;

export const Add = styled.button`
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: none;
  color: ${({ theme }) => theme.color.textMuted};
  cursor: pointer;

  &:hover,
  &:focus-visible {
    background: ${({ theme }) => theme.color.surface2};
    color: ${({ theme }) => theme.color.text};
  }

  svg {
    width: 16px;
    height: 16px;
  }
`;

/** A sidebar row that is a button instead of a link (Radi). */
export const RowButton = styled(NavLinkBase)`
  width: 100%;
  border: 0;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
`;

/** The call to action row: Create your first project. */
export const NavButton = styled(RowButton)`
  color: ${({ theme }) => theme.color.accentText};
`;

/** How many things wait behind a sidebar row. */
export const Count = styled.span`
  margin-left: auto;
  min-width: 20px;
  padding: 0 6px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.accentFill};
  color: ${({ theme }) => theme.color.onAccent};
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 700;
  line-height: 18px;
  text-align: center;
`;
