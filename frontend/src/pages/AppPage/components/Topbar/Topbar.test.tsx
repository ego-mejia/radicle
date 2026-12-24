import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { Topbar } from '.';

describe('Topbar', () => {
  it.each([
    ['/notebook', 'Notebook'],
    ['/planning', 'Planning'],
    ['/admin', 'Admin'],
    ['/dashboards', 'Dashboards'],
    ['/', 'Projects'],
  ])('names the section you are in: %s', async (path, name) => {
    mockFetch({ 'GET /api/v1/projects': { status: 200, body: { items: [] } } });
    renderWithProviders(<Topbar onMenu={() => undefined} />, makeClient(), path);
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' });
    expect(crumbs).toHaveTextContent(name);
  });
});
