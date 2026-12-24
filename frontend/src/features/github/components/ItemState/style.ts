import styled, { css } from 'styled-components';

export const State = styled.span<{ $state: 'open' | 'closed' | 'merged' | 'draft' }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;

  svg {
    flex: none;
    width: 16px;
    height: 16px;
    color: ${({ theme, $state }) =>
      $state === 'open'
        ? theme.color.green
        : $state === 'draft'
          ? theme.color.textMuted
          : theme.color.violet};
  }
`;

export const Label = styled.span<{ $hidden: boolean }>`
  ${({ $hidden }) =>
    $hidden &&
    css`
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    `}
`;
