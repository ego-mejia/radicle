import styled from 'styled-components';

export const Fine = styled.p`
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: ${({ theme }) => theme.fontSize.md};

  svg {
    width: 16px;
    height: 16px;
    color: ${({ theme }) => theme.color.green};
  }
`;

export const List = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    grid-template-columns: 16px 1fr;
    gap: 8px;
    font-size: ${({ theme }) => theme.fontSize.md};
    line-height: 1.4;
  }

  svg {
    width: 15px;
    height: 15px;
    margin-top: 2px;
    color: ${({ theme }) => theme.color.warning};
  }

  button {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: underline;
    text-decoration-color: ${({ theme }) => theme.color.border};
    text-underline-offset: 3px;
    cursor: pointer;
  }

  button:hover {
    text-decoration-color: currentColor;
  }
`;

export const Versions = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
    border-top: 1px solid ${({ theme }) => theme.color.border};
    font-size: ${({ theme }) => theme.fontSize.md};
  }

  li:first-child {
    border-top: 0;
  }

  small {
    margin-left: auto;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  p {
    flex-basis: 100%;
    margin: 0;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;
