import { Link } from '@tanstack/react-router';
import styled, { css } from 'styled-components';
import { Select } from '../../../../components/ui/Input';

/** The top of a space and its sections (ADR 0047): light, like the rest of the app. */
export const Hero = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  padding-bottom: ${({ theme }) => theme.space.lg};
  margin-bottom: ${({ theme }) => theme.space.lg};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
`;

export const Top = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
`;

export const Crumbs = styled.nav`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.fontSize.sm};
  color: ${({ theme }) => theme.color.textMuted};

  a {
    color: ${({ theme }) => theme.color.textMuted};
    text-decoration: none;
  }
  a:hover {
    color: ${({ theme }) => theme.color.text};
  }
  svg {
    width: 14px;
    height: 14px;
  }
`;

export const Here = styled.span`
  color: ${({ theme }) => theme.color.text};
  font-weight: 600;
`;

export const Actions = styled.div`
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
`;

const button = css`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  min-height: 36px;
  padding: 0 12px;
  border-radius: ${({ theme }) => theme.radius.md};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;

  svg {
    width: 16px;
    height: 16px;
  }
`;

const ghost = css`
  ${button};
  border: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};

  &:hover {
    background: ${({ theme }) => theme.color.surface2};
  }
`;

export const Ghost = styled.button`
  ${ghost};
`;

export const GhostLink = styled(Link)`
  ${ghost};
`;

export const Primary = styled.button`
  ${button};
  border: 1px solid ${({ theme }) => theme.color.accentFill};
  background: ${({ theme }) => theme.color.accentFill};
  color: ${({ theme }) => theme.color.onAccent};
`;

/** The space switch: every space you can read, as a compact select. */
export const Switch = styled(Select)`
  width: auto;
  max-width: 220px;
`;

export const Middle = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};

  h1 {
    margin: 0;
    font-size: clamp(28px, 4vw, 36px);
    line-height: 1.1;
    letter-spacing: -0.01em;
    text-wrap: balance;
  }
  p {
    margin: 0;
    max-width: 720px;
    font-size: ${({ theme }) => theme.fontSize.md};
    line-height: 1.55;
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Stats = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.lg};
  font-size: ${({ theme }) => theme.fontSize.sm};
  color: ${({ theme }) => theme.color.textMuted};

  b {
    color: ${({ theme }) => theme.color.text};
  }
`;

export const Search = styled.form`
  width: 100%;
  max-width: 520px;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  min-height: 40px;
  padding: 0 4px 0 12px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.textMuted};

  > svg {
    width: 16px;
    height: 16px;
    flex: none;
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: none;
    font: inherit;
    font-size: ${({ theme }) => theme.fontSize.md};
    color: ${({ theme }) => theme.color.text};
  }
  button {
    min-height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: ${({ theme }) => theme.radius.sm};
    background: ${({ theme }) => theme.color.surface2};
    color: ${({ theme }) => theme.color.text};
    font: inherit;
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 600;
    cursor: pointer;
  }
  &:focus-within {
    border-color: ${({ theme }) => theme.color.accent};
  }
`;

export const Pills = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

export const Pill = styled(Link)<{ $on: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 12px;
  border-radius: ${({ theme }) => theme.radius.full};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 600;
  text-decoration: none;
  border: 1px solid ${({ $on, theme }) => ($on ? theme.color.accentFill : theme.color.border)};
  background: ${({ $on, theme }) => ($on ? theme.color.accentFill : theme.color.surface)};
  color: ${({ $on, theme }) => ($on ? theme.color.onAccent : theme.color.text)};

  small {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.xs};
    opacity: 0.7;
  }
  &:hover {
    background: ${({ $on, theme }) => ($on ? theme.color.accentFill : theme.color.surface2)};
  }
`;
