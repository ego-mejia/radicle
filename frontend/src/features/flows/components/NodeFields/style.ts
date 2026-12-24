import styled from 'styled-components';

export const Fields = styled.div`
  display: flex;
  flex-direction: column;
  padding: 0 12px 12px;
  user-select: text;
`;

export const Label = styled.span`
  margin: 10px 0 5px;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
  font-weight: 600;
`;

export const Agents = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
`;

/** The chosen one in color, the rest in gray: no ring around it. */
export const Agent = styled.button`
  padding: 1px;
  border: 0;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: none;
  line-height: 0;
  cursor: pointer;
  filter: grayscale(1);
  opacity: 0.45;
  transition:
    filter 0.15s,
    opacity 0.15s;

  &[aria-pressed='true'] {
    filter: none;
    opacity: 1;
  }

  &:hover:not(:disabled) {
    opacity: 1;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.accent};
  }

  &:disabled {
    cursor: default;
  }
`;

export const Skills = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

export const Skill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  height: 24px;
  padding: 0 4px 0 8px;
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.color.surface2};
  font-size: ${({ theme }) => theme.fontSize.sm};

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    background: none;
    color: ${({ theme }) => theme.color.textMuted};
    cursor: pointer;
  }

  button:hover {
    color: ${({ theme }) => theme.color.text};
  }

  svg {
    width: 12px;
    height: 12px;
  }
`;

export const AddSkill = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px 0 6px;
  border: 1px dashed ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.sm};
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};

  &:hover,
  &:focus-within {
    border-color: ${({ theme }) => theme.color.textMuted};
    color: ${({ theme }) => theme.color.text};
  }

  svg {
    width: 12px;
    height: 12px;
  }

  /* The browser's own list, opened from anywhere on the chip. */
  select {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }
`;

export const Empty = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
