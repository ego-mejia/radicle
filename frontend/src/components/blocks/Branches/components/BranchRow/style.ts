import styled, { css, keyframes } from 'styled-components';
import type { BranchPart, BranchState } from '../../../types';

export const Row = styled.li`
  position: relative;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  /* The branch that leaves the line of its base. */
  &::before {
    content: '';
    position: absolute;
    top: 22px;
    left: -18px;
    width: 14px;
    border-top: 2px solid ${({ theme }) => theme.color.border};
  }

  &[data-state='merged']::before {
    border-color: ${({ theme }) => theme.color.accent};
  }

  &:last-child {
    border-bottom: 0;
  }
`;

export const Line = styled.div`
  display: grid;
  grid-template-columns: 72px minmax(140px, 1fr) auto auto minmax(92px, auto);
  align-items: center;
  gap: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.md};
  padding: 10px 0;

  @container (max-width: 640px) {
    grid-template:
      'key stage'
      'name name'
      'marks lines' / minmax(0, 1fr) auto;
  }
`;

export const Key = styled.span`
  display: inline-flex;
  align-items: center;

  > svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.textMuted};
  }

  @container (max-width: 640px) {
    grid-area: key;
  }
`;

export const Name = styled.div`
  min-width: 0;

  > button {
    display: inline;
    padding: 0;
    border: 0;
    background: none;
    color: ${({ theme }) => theme.color.text};
    font: inherit;
    font-size: ${({ theme }) => theme.fontSize.md};
    font-weight: 600;
    text-align: left;
    cursor: pointer;
    overflow-wrap: anywhere;
  }

  > button > svg {
    width: 14px;
    height: 14px;
    margin-left: 4px;
    color: ${({ theme }) => theme.color.textMuted};
    vertical-align: -2px;
    transition: transform 0.15s;
  }

  > button[aria-expanded='true'] > svg {
    transform: rotate(180deg);
  }

  > small {
    display: block;
    margin-top: 2px;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    overflow-wrap: anywhere;
  }

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.xs};
  }

  em {
    color: ${({ theme }) => theme.color.warning};
    font-style: normal;
  }

  @container (max-width: 640px) {
    grid-area: name;
  }
`;

export const Marks = styled.ul`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
  max-width: 260px;
  margin: 0;
  padding: 0;
  list-style: none;

  @container (max-width: 640px) {
    grid-area: marks;
    justify-content: flex-start;
  }
`;

const pulse = keyframes`
  from {
    opacity: 0.9;
    transform: scale(0.9);
  }

  to {
    opacity: 0;
    transform: scale(1.25);
  }
`;

export const Mark = styled.li<{ $state: BranchState; $active: boolean }>`
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
  min-width: 22px;
  height: 20px;
  padding: 0 5px;
  border: 2px solid ${({ theme }) => theme.color.text};
  border-radius: ${({ theme }) => theme.radius.sm};
  color: ${({ theme }) => theme.color.text};
  font-size: 10.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1;

  ${({ theme, $state }) =>
    $state === 'merged' &&
    css`
      border-color: ${theme.color.accentFill};
      background: ${theme.color.accentFill};
      color: ${theme.color.onAccent};
    `}

  ${({ theme, $state }) =>
    $state === 'ready' &&
    css`
      background: ${theme.color.text};
      color: ${theme.color.surface};
    `}

  ${({ theme, $active }) =>
    $active &&
    css`
      &::after {
        content: '';
        position: absolute;
        inset: -5px;
        border: 2px solid ${theme.color.accent};
        border-radius: 9px;
        animation: ${pulse} 1.6s ease-out infinite;
      }

      @media (prefers-reduced-motion: reduce) {
        &::after {
          opacity: 0.6;
          animation: none;
        }
      }
    `}
`;

export const Lines = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.xs};
  text-align: right;
  white-space: nowrap;

  b {
    color: ${({ theme }) => theme.color.text};
    font-weight: 600;
  }

  @container (max-width: 640px) {
    grid-area: lines;
  }
`;

export const Parts = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.space.md};
  margin: 0 0 ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.md};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};
  list-style: none;

  > li {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    align-items: start;
    gap: ${({ theme }) => theme.space.md};
  }
`;

export const Part = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.xs};
  min-width: 0;
`;

export const PartTitle = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.sm};
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.md};

  b {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
`;

export const Facts = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px ${({ theme }) => theme.space.md};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};

  a {
    color: ${({ theme }) => theme.color.text};
  }

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.xs};
    overflow-wrap: anywhere;
  }

  em {
    color: ${({ theme }) => theme.color.warning};
    font-style: normal;
  }
`;

export const Checks = styled.span<{ $checks: NonNullable<BranchPart['checks']> }>`
  color: ${({ theme, $checks }) =>
    $checks === 'failing'
      ? theme.color.danger
      : $checks === 'passing'
        ? theme.color.green
        : theme.color.info};
`;
