import styled from 'styled-components';

export const Root = styled.div`
  container-type: inline-size;
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};
`;

export const Trunk = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.sm};
  font-size: ${({ theme }) => theme.fontSize.md};

  code {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: ${({ theme }) => theme.fontSize.sm};
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  > span:not(:first-child) {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Node = styled.span<{ $gathers?: boolean }>`
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: ${({ theme, $gathers }) => ($gathers ? theme.color.accentFill : theme.color.text)};
  outline: ${({ theme, $gathers }) => ($gathers ? `2px solid ${theme.color.text}` : 'none')};
  outline-offset: 1px;
`;

export const Base = styled.section<{ $own: boolean }>`
  margin-top: ${({ theme, $own }) => ($own ? theme.space.sm : theme.space.lg)};
  margin-left: ${({ $own }) => ($own ? 0 : '14px')};
`;

export const In = styled.b`
  padding: 1px 8px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.accentFill};
  color: ${({ theme }) => theme.color.onAccent};
  font-size: ${({ theme }) => theme.fontSize.xs};
`;

export const Straight = styled.p`
  margin: ${({ theme }) => theme.space.lg} 0 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Progress = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.md};
  margin: ${({ theme }) => theme.space.sm} 0 0 22px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  white-space: nowrap;
`;

export const Bar = styled.span`
  flex: 1;
  max-width: 420px;
  height: 8px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface2};
  overflow: hidden;

  i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: ${({ theme }) => theme.color.accentFill};
  }
`;

export const Rows = styled.ul`
  margin: ${({ theme }) => theme.space.sm} 0 0 5px;
  padding: 0 0 0 16px;
  border-left: 2px solid ${({ theme }) => theme.color.border};
  list-style: none;
`;

export const Waiting = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.md};
  margin: ${({ theme }) => theme.space.sm} 0 0 22px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
