import styled, { css } from 'styled-components';
import type { SkillState } from '../../lib/status';

export const Card = styled.a<{ $state: SkillState }>`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};
  text-decoration: none;
  min-width: 0;

  ${({ $state, theme }) =>
    $state === 'review' &&
    css`
      border-left: 3px solid ${theme.color.warning};
    `}

  &:hover,
  &:focus-visible {
    border-color: ${({ theme }) => theme.color.accent};
  }
`;

export const Head = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.space.md};

  > div {
    flex: 1;
    min-width: 0;
  }

  b {
    display: block;
    font-family: ${({ theme }) => theme.fonts.title};
    font-size: ${({ theme }) => theme.fontSize.lg};
    font-weight: 800;
  }

  code {
    display: block;
    color: ${({ theme }) => theme.color.textMuted};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.xs};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const Icon = styled.span`
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.accentSoft};
  color: ${({ theme }) => theme.color.accentText};

  svg {
    width: 18px;
    height: 18px;
  }
`;

export const Text = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

export const Row = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  flex-wrap: wrap;

  > small {
    margin-left: auto;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.xs};
  }
`;

export const Figures = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 26px;

  small {
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.xs};
  }
`;
