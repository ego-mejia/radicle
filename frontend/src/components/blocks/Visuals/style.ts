import styled, { css } from 'styled-components';

export const Row = styled.ul`
  display: flex;
  gap: ${({ theme }) => theme.space.md};
  margin: 0;
  padding: 2px 2px ${({ theme }) => theme.space.sm};
  overflow-x: auto;
  scroll-snap-type: x proximity;
  list-style: none;

  > li {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 4px;
    width: 200px;
    scroll-snap-align: start;
  }
  > li[data-none] {
    width: 120px;
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accentText};
    outline-offset: 2px;
  }
`;

const card = css`
  display: flex;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};
  font: inherit;
  text-align: left;
`;

export const Card = styled.div`
  ${card}
`;

const pressed = css`
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.color.textMuted};
  }
  &[aria-pressed='true'] {
    border-color: ${({ theme }) => theme.color.accent};
    box-shadow: 0 0 0 2px ${({ theme }) => theme.color.accentSoft};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accentText};
    outline-offset: 2px;
  }
`;

export const Pick = styled.button`
  ${card}
  ${pressed}
`;

export const None = styled.button`
  ${card}
  ${pressed}
  align-items: center;
  justify-content: center;
  min-height: 120px;
  color: ${({ theme }) => theme.color.textMuted};
`;

// The drawing is a picture here: a click goes to the card, and what is taller gets cut.
export const Stage = styled.span`
  display: grid;
  place-items: center;
  width: 100%;
  height: 104px;
  overflow: hidden;
  pointer-events: none;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.bg};
  color: ${({ theme }) => theme.color.textMuted};

  > * {
    max-width: 100%;
  }
  > img,
  > svg:not(.lucide) {
    width: 100%;
    height: 104px;
    object-fit: contain;
  }
  figure,
  figure > * {
    width: 100%;
    min-height: 0;
    margin: 0;
  }
  figure svg {
    width: auto;
    max-width: 100%;
    height: auto;
    max-height: 104px;
  }
  > .lucide {
    width: 28px;
    height: 28px;
  }
`;

export const Text = styled.span`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  padding: ${({ theme }) => `${theme.space.sm} ${theme.space.md}`};
  font-size: ${({ theme }) => theme.fontSize.sm};
  line-height: 1.35;

  > b {
    font-size: ${({ theme }) => theme.fontSize.md};
  }
  > span:not(:last-child) {
    display: -webkit-box;
    overflow: hidden;
    color: ${({ theme }) => theme.color.textMuted};
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
  }
`;

export const Meta = styled.span`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  margin-top: auto;
  padding-top: 4px;
  color: ${({ theme }) => theme.color.textMuted};
  font-variant-numeric: tabular-nums;
`;

export const Kind = styled.span`
  padding: 1px 8px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.text};
`;

export const Open = styled.a`
  overflow: hidden;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  text-overflow: ellipsis;
  white-space: nowrap;
`;
