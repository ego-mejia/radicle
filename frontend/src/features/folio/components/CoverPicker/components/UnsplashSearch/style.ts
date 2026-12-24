import styled from 'styled-components';
import { Preview } from '../../style';

export const Search = styled.form`
  display: flex;
  gap: ${({ theme }) => theme.space.sm};

  > :first-child {
    flex: 1;
    min-width: 0;
  }
`;

export const Photo = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.xs};
  min-width: 0;

  a {
    overflow: hidden;
    color: ${({ theme }) => theme.color.textMuted};
    font-size: ${({ theme }) => theme.fontSize.sm};
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const Thumb = styled(Preview)<{ $color: string | null }>`
  height: 84px;
  background: ${({ theme, $color }) => $color ?? theme.color.surface2};

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

export const Note = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.color.textMuted};
  font-size: ${({ theme }) => theme.fontSize.sm};
`;
