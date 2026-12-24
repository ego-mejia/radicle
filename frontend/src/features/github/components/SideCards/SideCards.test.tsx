import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CONNECTION, REPO } from '../../test/fixtures';
import { SideCards } from '.';

const URL = '/api/v1/projects/PA/repos/shop/github';
const at = { project: 'PA', host: 'github.com', repos: [REPO] };

describe('SideCards', () => {
  it('turns the new issues off for the Inbox', async () => {
    const calls = mockFetch({ [`PATCH ${URL}`]: { status: 200, body: CONNECTION } });
    renderWithProviders(<SideCards {...at} webhooks={false} canManage />);
    const toggle = await screen.findByRole('switch', { name: "They go into the project's Inbox" });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    await waitFor(() => expect(calls[0]?.body).toEqual({ issues_to_inbox: false }));
    // Nobody outside this computer can call it, so there is no webhook to offer.
    expect(screen.queryByRole('button', { name: /webhook/i })).toBeNull();
  });

  it('gives the webhook to paste on GitHub', async () => {
    const webhook = { url: 'https://radicle.example.com/hook', secret: 'only-once' };
    mockFetch({ [`POST ${URL}/webhook`]: { status: 201, body: webhook } });
    renderWithProviders(<SideCards {...at} webhooks canManage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Create webhook' }));
    expect(await screen.findByLabelText('Payload URL')).toHaveValue(webhook.url);
    expect(screen.getByLabelText('Secret')).toHaveValue('only-once');
    expect(screen.getByRole('link', { name: /Open the repo's webhooks/ })).toHaveAttribute(
      'href',
      'https://github.com/monica/shop/settings/hooks/new',
    );
  });

  it('only lets an admin of the project change them', async () => {
    renderWithProviders(<SideCards {...at} webhooks canManage={false} />);
    expect(await screen.findByRole('switch')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Create webhook' })).toBeNull();
  });
});
