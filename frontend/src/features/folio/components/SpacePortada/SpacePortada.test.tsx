import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SpacePortada } from '.';

const doc = (id: string, title: string, description = '') => ({
  id,
  slug: id,
  title,
  kind: 'page',
  icon: null,
  space: 'eng',
  parent_id: null,
  version: 1,
  metadata: { description },
  published_at: '2026-10-20T12:00:00Z',
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-21T12:00:00Z',
});

const OVERVIEW = {
  pages: 6,
  folders: 1,
  sections: [
    { key: 'specs', doc_types: ['build-spec'], visible: true, count: 2 },
    { key: 'decisions', doc_types: ['decision-log'], visible: false, count: 4 },
    { key: 'guides', doc_types: ['how-to'], visible: true, count: 3 },
    { key: 'docs', doc_types: ['reference'], visible: true, count: 0 },
  ],
  participants: [],
  everyone_role: 'reader',
};

const SPACE = {
  id: 'sp1',
  key: 'eng',
  name: 'Ingeniería',
  description: '',
  kind: 'team',
  icon: null,
  cover_asset_id: null,
  cover: null,
  created_at: '2026-10-01T00:00:00Z',
  permissions: ['view'],
  verify_days: 90,
  ai_enabled: true,
  show_readers: false,
};

const PHOTO = {
  kind: 'unsplash',
  preset: null,
  url: 'https://images.unsplash.com/photo-aa1?w=1920',
  color: '#26402A',
  description: 'Montañas',
  credit: {
    author: 'Mónica Ruiz',
    author_url: 'https://unsplash.com/@monica?utm_source=radicle&utm_medium=referral',
    photo_url: 'https://unsplash.com/photos/aa1?utm_source=radicle&utm_medium=referral',
    source_url: 'https://unsplash.com/?utm_source=radicle&utm_medium=referral',
  },
};

function mockSpace(cover: unknown) {
  mockFetch({
    'GET /api/v1/folio/spaces/eng': { status: 200, body: { ...SPACE, cover } },
    'GET /api/v1/folio/spaces/eng/overview': { status: 200, body: OVERVIEW },
    'GET /api/v1/folio/nodes': (req) => ({
      status: 200,
      body: { items: answer(new URL(req.url).searchParams.get('q') ?? '') },
    }),
  });
}

function answer(q: string) {
  if (q.includes('start-here')) return [doc('g0', 'Onboarding', 'Empieza aquí.')];
  if (q.includes('build-spec')) return [doc('s5', 'Etapa 5', 'Integraciones')];
  if (q.includes('decision-log')) return [doc('a1', 'pgvector')];
  if (q.includes('how-to')) return [doc('g0', 'Onboarding'), doc('g1', 'Despliegue')];
  return [doc('g1', 'Despliegue')];
}

describe('SpacePortada', () => {
  it('starts with the pinned page and shows the latest of each visible section', async () => {
    mockSpace(null);
    const { container } = renderWithProviders(<SpacePortada space="eng" />);
    expect(await screen.findByRole('link', { name: /Onboarding/ })).toHaveAttribute(
      'href',
      '/folio/p/g0-g0',
    );
    expect(await screen.findByRole('link', { name: /Etapa 5/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all 2' })).toHaveAttribute(
      'href',
      '/folio/s/eng/specs',
    );
    expect(screen.queryByText('pgvector')).not.toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: /Despliegue/ })).toHaveLength(2);
    // Without a cover the card is clean: no drawing behind it (RAD-186).
    expect(container.querySelector('article svg, article img')).toBeNull();
  });

  it("shows the space's cover over the card, with the photo's credit", async () => {
    mockSpace(PHOTO);
    const { container } = renderWithProviders(<SpacePortada space="eng" />);
    expect(await screen.findByRole('link', { name: 'Mónica Ruiz' })).toHaveAttribute(
      'href',
      PHOTO.credit.author_url,
    );
    expect(container.querySelector('article img')).toHaveAttribute('src', PHOTO.url);
    expect(screen.getByRole('link', { name: /Onboarding/ })).toHaveAttribute(
      'href',
      '/folio/p/g0-g0',
    );
  });
});
