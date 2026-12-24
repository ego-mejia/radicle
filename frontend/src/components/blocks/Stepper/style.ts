import styled, { type DefaultTheme } from 'styled-components';
import type { StepStatus } from '../types';

const tone = (theme: DefaultTheme, status: StepStatus) =>
  ({
    done: theme.color.green,
    current: theme.color.info,
    next: theme.color.textMuted,
    blocked: theme.color.danger,
  })[status];

export const Steps = styled.ol`
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(110px, 1fr);
  gap: ${({ theme }) => theme.space.md};
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-x: auto;

  @media (max-width: 480px) {
    grid-auto-flow: row;
  }
`;

export const Step = styled.li<{ $status: StepStatus }>`
  display: grid;
  grid-template-columns: auto 1fr;
  align-content: start;
  gap: 2px ${({ theme }) => theme.space.sm};
  --tone: ${({ theme, $status }) => tone(theme, $status)};
  opacity: ${({ $status }) => ($status === 'next' ? 0.75 : 1)};
`;

export const Dot = styled.span`
  display: grid;
  place-items: center;
  grid-row: span 3;
  width: 22px;
  height: 22px;
  border: 2px solid var(--tone);
  border-radius: ${({ theme }) => theme.radius.full};
  color: var(--tone);
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 700;
`;

export const Label = styled.strong`
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.md};
`;

export const Status = styled.span`
  color: var(--tone);
  font-size: ${({ theme }) => theme.fontSize.xs};
  font-weight: 600;
  text-transform: uppercase;
`;

export const Detail = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
