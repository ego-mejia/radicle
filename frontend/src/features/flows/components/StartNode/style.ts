import styled from 'styled-components';
import { HEAD, START_GAP, START_W } from '../../lib/layout';

type State = { $selected: boolean; $passed: boolean; $wrong: boolean };

export const Start = styled.button<State>`
  position: absolute;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  width: ${START_W}px;
  height: ${HEAD}px;
  padding: 0 14px 0 10px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme, $passed }) => ($passed ? theme.color.accentSoft : theme.color.surface)};
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 0 0
    ${({ theme, $selected, $passed, $wrong }) =>
      $wrong
        ? `2px ${theme.color.warning}`
        : $selected || $passed
          ? `2px ${theme.color.accent}`
          : `1px ${theme.color.border}`};

  /* The line to the first step. */
  &::after {
    content: '';
    position: absolute;
    top: 50%;
    left: 100%;
    width: ${START_GAP - 6}px;
    height: 2px;
    background: ${({ theme, $passed }) => ($passed ? theme.color.accent : theme.color.textMuted)};
    transform: translateY(-50%);
    pointer-events: none;
  }

  &:disabled {
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 3px;
  }

  span {
    min-width: 0;
  }

  b,
  small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  b {
    font-size: ${({ theme }) => theme.fontSize.md};
    font-weight: 650;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;

export const Icon = styled.span<{ $passed: boolean }>`
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: ${({ theme, $passed }) => ($passed ? theme.color.accentFill : theme.color.surface2)};
  color: ${({ theme, $passed }) => ($passed ? theme.color.onAccent : theme.color.text)};

  svg {
    width: 18px;
    height: 18px;
  }
`;
