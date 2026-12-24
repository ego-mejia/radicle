import styled from 'styled-components';
import type { ProjectColorName } from '../../../../styles/theme';

export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
`;

export const Choice = styled.label<{ $color: ProjectColorName }>`
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme, $color }) => theme.project[$color]};
  cursor: pointer;

  input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.surface};
    visibility: hidden;
  }

  &:has(input:checked) {
    box-shadow:
      0 0 0 2px ${({ theme }) => theme.color.surface},
      0 0 0 4px ${({ theme, $color }) => theme.project[$color]};
  }

  &:has(input:checked) svg {
    visibility: visible;
  }

  &:has(input:focus-visible) {
    outline: 2px solid ${({ theme }) => theme.color.text};
    outline-offset: 5px;
  }

  &:has(input:disabled) {
    opacity: 0.6;
    cursor: default;
  }
`;
