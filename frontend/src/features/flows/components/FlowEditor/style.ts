import styled from 'styled-components';

/** As tall as what is left of the window, so the board needs no page scroll. */
export const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  height: calc(100vh - 100px);
  min-height: 520px;

  > :first-child {
    margin-bottom: 0;
  }

  @media (max-width: 900px) {
    height: auto;
  }
`;

export const Notice = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  padding: 8px 12px;
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surface2};
  font-size: ${({ theme }) => theme.fontSize.md};

  span {
    flex: 1;
    min-width: 200px;
  }
`;

export const Frame = styled.div`
  display: flex;
  flex: 1;
  min-height: 0;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  overflow: hidden;

  &[hidden] {
    display: none;
  }

  @media (max-width: 900px) {
    flex-direction: column;
  }
`;

export const Board = styled.div`
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;

  @media (max-width: 900px) {
    min-height: 62vh;
  }
`;

/** Over the board. What it leaves free still moves the board. */
export const Tools = styled.div`
  position: absolute;
  z-index: 5;
  top: ${({ theme }) => theme.space.md};
  right: ${({ theme }) => theme.space.md};
  left: ${({ theme }) => theme.space.md};
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};
  align-items: center;
  justify-content: space-between;
  pointer-events: none;

  > * {
    max-width: 100%;
    pointer-events: auto;
  }
`;

export const Group = styled.div`
  display: flex;
  padding: 4px;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};

  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
`;
