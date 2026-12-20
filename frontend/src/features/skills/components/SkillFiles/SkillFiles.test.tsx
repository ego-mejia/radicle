import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { SkillFiles } from '.';

describe('SkillFiles', () => {
  it('folds each file under its path and line count', async () => {
    renderWithProviders(
      <SkillFiles
        files={[
          { path: 'scripts/map.py', content: 'a = 1\nb = 2' },
          { path: 'reference.md', content: '# Fields' },
        ]}
      />,
    );
    expect(await screen.findByText('scripts/map.py')).toBeInTheDocument();
    expect(screen.getByText('2 lines')).toBeInTheDocument();
    expect(screen.getByText('reference.md')).toBeInTheDocument();
    expect(screen.getByText('# Fields')).toBeInTheDocument();
  });
});
