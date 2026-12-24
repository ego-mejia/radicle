import styled from 'styled-components';

export const Swatches = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: ${({ theme }) => theme.space.md};
`;

export const Preview = styled.span`
  display: block;
  height: 64px;
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
`;

export const Swatch = styled.button`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xs};
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: ${({ theme }) => theme.color.textMuted};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSize.sm};
  text-align: left;
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.color.text};
  }
  &:disabled {
    cursor: progress;
  }
  &[aria-pressed='true'] {
    color: ${({ theme }) => theme.color.text};
    font-weight: 600;
  }
  &[aria-pressed='true'] ${Preview} {
    outline: 2px solid ${({ theme }) => theme.color.text};
    outline-offset: 2px;
  }
`;

export const Drop = styled.button`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.space.sm};
  min-height: 150px;
  padding: ${({ theme }) => theme.space.xl};
  border: 1px dashed ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.textMuted};
  font: inherit;
  cursor: pointer;

  svg {
    width: 24px;
    height: 24px;
  }
  &:hover {
    border-color: ${({ theme }) => theme.color.textMuted};
    color: ${({ theme }) => theme.color.text};
  }
  &:disabled {
    cursor: progress;
  }
`;
