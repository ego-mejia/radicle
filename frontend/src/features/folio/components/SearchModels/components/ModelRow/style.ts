import styled from 'styled-components';

export const Row = styled.tr`
  td {
    padding: ${({ theme }) => theme.space.sm};
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    vertical-align: top;
  }

  &:last-child td {
    border-bottom: 0;
  }
`;

export const Name = styled.td`
  display: flex;
  flex-direction: column;
  gap: 2px;

  b {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    word-break: break-all;
  }

  small {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Error = styled.small`
  && {
    color: ${({ theme }) => theme.color.danger};
  }
`;

export const Actions = styled.td`
  text-align: right;
  white-space: nowrap;

  > div {
    display: inline-flex;
    gap: ${({ theme }) => theme.space.xs};
    align-items: center;
  }
`;

/** How far along: a download, or the re-embedding after a switch. */
export const Bar = styled.div<{ $percent: number }>`
  height: 6px;
  max-width: 260px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  overflow: hidden;

  &::after {
    content: '';
    display: block;
    height: 100%;
    width: ${({ $percent }) => Math.min(100, Math.max(0, $percent))}%;
    background: ${({ theme }) => theme.color.accentFill};
    transition: width 0.4s ease;
  }

  @media (prefers-reduced-motion: reduce) {
    &::after {
      transition: none;
    }
  }
`;
