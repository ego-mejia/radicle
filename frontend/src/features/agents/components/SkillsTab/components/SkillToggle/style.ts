import styled from 'styled-components';

/** A label: a click on it is a click on its switch. The link inside goes to the skill. */
export const Card = styled.label<{ $on: boolean; $still: boolean }>`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  height: 100%;
  padding: 14px;
  border: 1px solid ${({ theme, $on }) => ($on ? theme.color.accent : theme.color.border)};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  box-shadow: ${({ theme, $on }) => ($on ? `inset 0 0 0 1px ${theme.color.accent}` : 'none')};
  cursor: ${({ $still }) => ($still ? 'default' : 'pointer')};

  &:hover {
    border-color: ${({ theme, $on, $still }) =>
      $still && !$on ? theme.color.border : theme.color.accent};
  }

  p {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
  }
`;

export const Head = styled.span`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};

  > div {
    display: grid;
    flex: 1;
    min-width: 0;
  }

  a {
    overflow: hidden;
    color: ${({ theme }) => theme.color.text};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:hover {
      text-decoration: underline;
    }
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.xs};
  }
`;

export const Chips = styled.span`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
`;
