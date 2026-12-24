import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { ShareButton } from '.';

describe('ShareButton', () => {
  it.each([
    ['agent', 'bolt', '/api/v1/agents/bolt/bundle', 'with its prompt and skills'],
    ['skill', 'import-jira', '/api/v1/skills/import-jira/bundle', 'this skill'],
    ['prompt', 'bolt', '/api/v1/agents/bolt/prompt/bundle', 'prompt in use'],
    ['view', 'v1', '/api/v1/views/v1/bundle', 'none of your data'],
    ['tour', 't1', '/api/v1/assistant/tours/t1/bundle', 'with its steps'],
  ] as const)('downloads the %s as a .radicle file', async (kind, id, href, hint) => {
    renderWithProviders(<ShareButton kind={kind} id={id} name="Bolt" />);
    const link = await screen.findByRole('link', { name: 'Share' });
    expect(link).toHaveAttribute('href', href);
    expect(link).toHaveAttribute('download');
    expect(link.getAttribute('title')).toContain(hint);
  });
});
