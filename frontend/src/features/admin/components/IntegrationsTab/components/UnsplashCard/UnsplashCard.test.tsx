import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../../../test/renderWithProviders';
import { UnsplashCard } from '.';

const OFF = { enabled: false, has_key: false, app_name: 'radicle' };
const ON = { enabled: true, has_key: true, app_name: 'radicle' };

describe('UnsplashCard', () => {
  it('turns Unsplash on with a key it never shows again, and off by removing it', async () => {
    const sent: unknown[] = [];
    mockFetch({
      'GET /api/v1/admin/unsplash': { status: 200, body: OFF },
      'PUT /api/v1/admin/unsplash': (_req, body) => {
        sent.push(body);
        return { status: 200, body: (body as { access_key: string }).access_key ? ON : OFF };
      },
    });
    renderWithProviders(<UnsplashCard />);
    expect(await screen.findByText('Off')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Access key'), 'test-key');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('On')).toBeInTheDocument();
    expect(screen.getByLabelText('Access key')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Remove the key' }));
    expect(await screen.findByText('Off')).toBeInTheDocument();
    expect(sent).toEqual([{ app_name: 'radicle', access_key: 'test-key' }, { access_key: '' }]);
  });

  it('shows why the key was not saved', async () => {
    mockFetch({
      'GET /api/v1/admin/unsplash': { status: 200, body: OFF },
      'PUT /api/v1/admin/unsplash': {
        status: 422,
        body: { status: 422, detail: 'The app name is needed', errors: [] },
      },
    });
    renderWithProviders(<UnsplashCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('The app name is needed'),
    );
  });
});
