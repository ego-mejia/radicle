import styled from 'styled-components';

export { Head, Icon, Row, Text } from '../../../skills/components/SkillCard/style';

/** All of it opens the flow, through its name's link; its buttons stay above. */
export const Card = styled.article`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.md};
  min-width: 0;
  padding: ${({ theme }) => theme.space.lg};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  background: ${({ theme }) => theme.color.surface};
  color: ${({ theme }) => theme.color.text};

  b a {
    color: inherit;
    text-decoration: none;
    outline: none;
  }

  b a::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: ${({ theme }) => theme.radius.lg};
  }

  &:hover,
  &:has(b a:focus-visible) {
    border-color: ${({ theme }) => theme.color.accent};
  }
`;

export const Actions = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space.sm};
  width: fit-content;
  margin-top: auto;
`;
