import styled from 'styled-components';

export const Page = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.space.xl};
  max-width: 1160px;
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.lg};
`;

export const Heading = styled.h2`
  margin: 0 0 ${({ theme }) => theme.space.md};
  font: 800 18px/1.25 ${({ theme }) => theme.fonts.title};
`;

export const Progress = styled.div`
  display: grid;
  gap: 6px;
  min-width: 200px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-variant-numeric: tabular-nums;

  progress {
    appearance: none;
    width: 100%;
    height: 8px;
    overflow: hidden;
    border: 0;
    border-radius: ${({ theme }) => theme.radius.full};
    background: ${({ theme }) => theme.color.surface2};
  }
  progress::-webkit-progress-bar {
    background: ${({ theme }) => theme.color.surface2};
  }
  progress::-webkit-progress-value {
    border-radius: ${({ theme }) => theme.radius.full};
    background: ${({ theme }) => theme.color.accentFill};
    transition: width 0.3s ease;
  }
  progress::-moz-progress-bar {
    background: ${({ theme }) => theme.color.accentFill};
  }
`;

export const Mosaic = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: ${({ theme }) => theme.space.lg};
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
  }
`;

export const Card = styled.article`
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
`;

export const Seen = styled.span`
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.green};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 600;

  svg {
    width: 13px;
    height: 13px;
  }
`;

export const Body = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: ${({ theme }) => theme.space.lg};

  h2,
  h3 {
    margin: 0;
    font: 800 17px/1.25 ${({ theme }) => theme.fonts.title};
  }
  p {
    margin: 0;
    color: ${({ theme }) => theme.color.text};
    font-size: ${({ theme }) => theme.fontSize.md};
    line-height: 1.45;
  }
  p + p {
    color: ${({ theme }) => theme.color.textMuted};
  }
  p b {
    font-weight: 600;
  }
  button {
    margin-top: auto;
  }
`;
