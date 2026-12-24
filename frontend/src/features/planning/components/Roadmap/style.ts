import styled from 'styled-components';
import type { ProjectColorName } from '../../../../styles/theme';

export { Dot } from '../SprintsTab/style';

const LABEL = '260px';
const LABEL_NARROW = '120px';

export const Chart = styled.div`
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
`;

export const Body = styled.div`
  position: relative;
`;

export const Row = styled.div<{ $closed?: boolean }>`
  display: grid;
  grid-template-columns: ${LABEL} 1fr;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  opacity: ${({ $closed }) => ($closed ? 0.6 : 1)};

  @media (max-width: 760px) {
    grid-template-columns: ${LABEL_NARROW} 1fr;
  }
`;

export const Head = styled.span`
  padding: 10px ${({ theme }) => theme.space.md};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;

export const Label = styled.span`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  min-width: 0;
  padding: 10px ${({ theme }) => theme.space.md};

  span:last-child {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const Key = styled.span`
  flex: none;
  width: 48px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSize.xs};

  @media (max-width: 760px) {
    display: none;
  }
`;

export const Track = styled.div`
  position: relative;
  min-height: 42px;
`;

export const Month = styled.span`
  position: absolute;
  top: 0;
  bottom: 0;
  padding: 10px 0 0 6px;
  border-left: 1px solid ${({ theme }) => theme.color.border};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
  white-space: nowrap;
`;

export const Line = styled.i`
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px solid ${({ theme }) => theme.color.border};
`;

export const Bar = styled.a<{ $tone?: ProjectColorName; $undated: boolean }>`
  position: absolute;
  top: 11px;
  height: 20px;
  min-width: 8px;
  overflow: hidden;
  border: 1.5px solid
    ${({ theme, $tone }) => ($tone ? theme.project[$tone] : theme.color.textMuted)};
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme, $tone }) => ($tone ? `${theme.project[$tone]}38` : theme.color.surface2)};
  border-style: ${({ $undated }) => ($undated ? 'dashed' : 'solid')};

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
    outline-offset: 2px;
  }
`;

export const Fill = styled.i<{ $tone?: ProjectColorName; $percent: number }>`
  display: block;
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: ${({ theme, $tone }) => ($tone ? `${theme.project[$tone]}8C` : theme.color.catDone)};
`;

export const Overlay = styled.div`
  position: absolute;
  top: 0;
  bottom: 0;
  left: ${LABEL};
  right: 0;
  pointer-events: none;

  @media (max-width: 760px) {
    left: ${LABEL_NARROW};
  }
`;

export const Today = styled.i`
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 2px solid ${({ theme }) => theme.color.accent};
`;

export const Help = styled.p`
  margin: 0;
  padding: ${({ theme }) => `${theme.space.sm} ${theme.space.md}`};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.xs};
`;
