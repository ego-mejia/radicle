import styled from 'styled-components';
import { accentLink } from '../../../../styles/marks';

export const List = styled.ul`
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;

  > li {
    display: grid;
    gap: ${({ theme }) => theme.space.xs};
    padding: ${({ theme }) => theme.space.md} 0;
    min-width: 0;
  }

  > li + li {
    border-top: 1px solid ${({ theme }) => theme.color.border};
  }

  > li:first-child {
    padding-top: 0;
  }

  > li:last-child {
    padding-bottom: 0;
  }
`;

export const Where = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 ${({ theme }) => theme.space.sm};
  font-size: ${({ theme }) => theme.fontSize.sm};

  a {
    ${accentLink}
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  span {
    color: ${({ theme }) => theme.color.textMuted};
  }
`;

export const Change = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.space.sm};
  min-width: 0;

  svg {
    flex: none;
    width: 14px;
    height: 14px;
    margin-top: 4px;
    color: ${({ theme }) => theme.color.textMuted};
  }

  p {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  del {
    color: ${({ theme }) => theme.color.textMuted};
  }

  ins {
    margin-left: ${({ theme }) => theme.space.sm};
    font-weight: 600;
    text-decoration: none;
  }
`;
