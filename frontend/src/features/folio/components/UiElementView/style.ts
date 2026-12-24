import styled from 'styled-components';
import { themes, type ThemeMode } from '../../../../styles/theme';

export const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.lg};
`;

export const Card = styled.section`
  min-width: 0;
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  h2 {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSize.lg};
    font-weight: 700;
  }
  ul {
    margin: ${({ theme }) => `${theme.space.sm} 0 0`};
    padding-left: 18px;
    line-height: 1.6;
  }
`;

export const Head = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  min-height: 32px;

  h2 {
    margin-right: auto;
  }
`;

export const Segments = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 2px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};

  button {
    min-height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: ${({ theme }) => theme.radius.sm};
    background: transparent;
    color: ${({ theme }) => theme.color.textMuted};
    font: inherit;
    font-size: ${({ theme }) => theme.fontSize.md};
    cursor: pointer;
  }
  button[aria-pressed='true'] {
    background: ${({ theme }) => theme.color.surface};
    color: ${({ theme }) => theme.color.text};
    font-weight: 600;
    box-shadow: 0 0 0 1px ${({ theme }) => theme.color.border};
  }
  button:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accentText};
    outline-offset: 1px;
  }
`;

// The page behind the element in the chosen mode, whatever the reader's is.
export const Stage = styled.div<{ $mode: ThemeMode }>`
  margin-top: ${({ theme }) => theme.space.md};
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ $mode }) => themes[$mode].color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ $mode }) => themes[$mode].color.bg};
`;

export const States = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  margin-top: ${({ theme }) => theme.space.md};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.md};
`;

export const Language = styled.span`
  color: ${({ theme }) => theme.color.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Code = styled.pre`
  margin: ${({ theme }) => `${theme.space.md} 0 0`};
  padding: ${({ theme }) => theme.space.lg};
  max-height: 480px;
  overflow: auto;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.md};
  line-height: 1.6;
`;
