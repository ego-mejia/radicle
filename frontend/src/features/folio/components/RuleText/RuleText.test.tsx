import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { RuleText } from '.';

it('shows what goes between backticks as code', () => {
  const { container } = render(<RuleText text="Every button uses `useTheme`, never a copy." />);
  expect(screen.getByText('useTheme').tagName).toBe('CODE');
  expect(container).toHaveTextContent('Every button uses useTheme, never a copy.');
});
