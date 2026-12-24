import { Link } from '@tanstack/react-router';
import styled, { css } from 'styled-components';
import type { DueKey } from '../../lib/groups';

export const Row = styled.div<{ $closed: boolean }>`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xs};
  min-width: 0;
  color: ${({ theme, $closed }) => ($closed ? theme.color.textMuted : theme.color.text)};
`;

export const Text = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSize.md};
  line-height: 1.4;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

export const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.xs};
`;

const chip = css`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 600;
  white-space: nowrap;
  text-decoration: none;

  svg {
    width: 12px;
    height: 12px;
    flex: none;
  }

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
  }
`;

export const Chip = styled.span<{ $link?: boolean }>`
  ${chip};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme, $link }) => ($link ? theme.color.info : theme.color.textMuted)};

  &:is(a):hover {
    color: ${({ theme }) => theme.color.text};
  }
`;

export const TicketChip = styled(Link)`
  ${chip};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.info};

  &:hover {
    color: ${({ theme }) => theme.color.text};
  }
`;

export const Due = styled.span<{ $tone: DueKey | 'neutral' }>`
  ${chip};
  background: ${({ theme, $tone }) =>
    $tone === 'today' ? theme.color.accentSoft : theme.color.surface2};
  color: ${({ theme, $tone }) =>
    $tone === 'late'
      ? theme.color.warning
      : $tone === 'today'
        ? theme.color.accentText
        : theme.color.textMuted};
`;

export const Started = styled.span`
  ${chip};
  background: ${({ theme }) => theme.color.accentFill};
  color: ${({ theme }) => theme.color.onAccent};
`;

export const Thumb = styled.a`
  display: inline-block;
  line-height: 0;
  border-radius: ${({ theme }) => theme.radius.sm};
  overflow: hidden;
  box-shadow: 0 0 0 1px ${({ theme }) => theme.color.border};

  img {
    width: 44px;
    height: 30px;
    object-fit: cover;
  }
`;
