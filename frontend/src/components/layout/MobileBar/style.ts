import styled from 'styled-components';

/** Height of the bar; the content and Radi leave this much room at the bottom. */
export const MOBILE_BAR = '58px';

export const Bar = styled.nav`
  display: none;

  @media (max-width: 860px) {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 38;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    height: calc(${MOBILE_BAR} + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    border-top: 1px solid ${({ theme }) => theme.color.border};
    background: ${({ theme }) => theme.color.surface};
  }
`;

export const Item = styled.a`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 0;
  background: none;
  color: ${({ theme }) => theme.color.textMuted};
  font: inherit;
  font-size: 11px;
  text-decoration: none;
  cursor: pointer;

  svg {
    width: 20px;
    height: 20px;
  }

  &[data-status='active'] {
    color: ${({ theme }) => theme.color.text};
    font-weight: 700;
    box-shadow: inset 0 3px 0 ${({ theme }) => theme.color.accent};

    svg {
      color: ${({ theme }) => theme.color.accentText};
    }
  }
`;

export const Count = styled.b`
  position: absolute;
  top: 5px;
  left: calc(50% + 6px);
  min-width: 17px;
  padding: 0 4px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.accentFill};
  color: ${({ theme }) => theme.color.onAccent};
  font-size: 10px;
  line-height: 17px;
  text-align: center;
`;
