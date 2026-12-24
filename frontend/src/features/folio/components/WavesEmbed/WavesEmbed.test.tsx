import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { PLAN } from '../../../milestones/fixtures';
import { DocContent } from '../DocContent';
import { b, doc } from '../DocContent/testDoc';

const WAVES = 'GET /api/v1/projects/PA/milestones/V1/waves';
const attrs = { project: 'PA', milestone: 'V1' };

describe('WavesEmbed', () => {
  it("draws the milestone's waves, with a link to its page", async () => {
    mockFetch({ [WAVES]: { status: 200, body: PLAN } });
    renderWithProviders(<DocContent doc={doc(b('milestoneWaves', attrs))} />);
    expect(await screen.findByRole('list', { name: 'Waves' })).toHaveTextContent('Import the data');
    expect(screen.getByRole('link', { name: 'Open the milestone' })).toHaveAttribute(
      'href',
      '/p/PA/milestones/V1',
    );
  });

  it('draws the load when the page asks for it', async () => {
    mockFetch({ [WAVES]: { status: 200, body: PLAN } });
    renderWithProviders(<DocContent doc={doc(b('milestoneWaves', { ...attrs, view: 'load' }))} />);
    expect(await screen.findByRole('list', { name: 'Ranking' })).toHaveTextContent('20 min');
  });

  it('says why it cannot show it', async () => {
    const body = { status: 404, detail: "No milestone 'V1' in PA.", errors: [] };
    mockFetch({ [WAVES]: { status: 404, body } });
    renderWithProviders(<DocContent doc={doc(b('milestoneWaves', attrs))} />);
    expect(await screen.findByRole('alert')).toHaveTextContent("No milestone 'V1' in PA.");
  });
});
