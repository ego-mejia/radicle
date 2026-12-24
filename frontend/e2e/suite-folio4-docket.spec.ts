import { expect, test, type Page } from '@playwright/test';

/**
 * Folio phase 4: a build spec makes its Docket tickets and shows their progress, and Docket
 * shows the docs of a ticket. Runs after suite.spec.ts on the same instance (it signs in as
 * its admin).
 */
test.describe.configure({ mode: 'serial' });

const ADMIN = { email: 'fernando@example.com', password: 'e2e-password-1' };
const META = {
  doc_type: 'how-to',
  labels: ['soporte'],
  owner: '@fernando',
  audiences: ['everyone'],
  language: 'es',
};
const SPEC = `## Objetivo y alcance

La primera versión de la tienda.

## Entregables

| # | Entregable | Incluye | Se acepta cuando |
| --- | --- | --- | --- |
| 1 | Catálogo | Listado y filtros | Veo los productos con su precio |
| 2 | Carrito | Agregar y quitar | El carrito sobrevive al recargar |

## Avance

::progress{}
`;
const GUIDE = `El agente de soporte contesta a los clientes. Avance en :ticket[AC-1].

# Conectar el agente de soporte

Crea el agente de soporte en Admin, Agentes, y conéctalo con su token desde Claude Code.
`;

let admin: Page;
const ids: Record<string, string> = {};

async function api<T = unknown>(method: string, url: string, body?: unknown, ok409 = false) {
  return admin.evaluate(
    async ({ method, url, body, ok409 }) => {
      const csrf = document.cookie.match(/radicle_csrf=([^;]+)/)?.[1] ?? '';
      const r = await fetch(`/api/v1${url}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await r.text();
      if (!r.ok && !(ok409 && r.status === 409)) {
        throw new Error(`${method} ${url}: ${r.status} ${text}`);
      }
      return (text ? JSON.parse(text) : null) as T;
    },
    { method, url, body, ok409 },
  );
}

async function page(title: string, md: string, meta: Record<string, unknown>) {
  const node = await api<{ id: string }>('POST', '/folio/nodes', {
    space: 'tienda',
    kind: 'page',
    title,
  });
  await api('PUT', `/folio/nodes/${node.id}/draft`, { content_md: md, metadata: meta });
  await api('POST', `/folio/nodes/${node.id}/publish`, { change_note: 'Primera versión' });
  return node.id;
}

test.beforeAll(async ({ browser }) => {
  admin = await (await browser.newContext()).newPage();
  await admin.goto('/login');
  await admin.getByLabel('Email').fill(ADMIN.email);
  await admin.getByLabel('Password').fill(ADMIN.password);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await admin.waitForURL((u) => !u.pathname.startsWith('/login'));

  // Tolerates a second run against the same instance.
  await api('POST', '/projects', { key: 'AC', name: 'Acme Shop' }, true);
  await api('POST', '/projects/AC/areas', { name: 'Backend' }, true);
  await api('POST', '/projects/AC/milestones', { name: 'V1' }, true);
  await api('POST', '/projects/AC/tickets', {
    type: 'task',
    title: 'Conectar el agente de soporte',
    area: 'Backend',
  });
  await api('POST', '/folio/spaces', { key: 'tienda', name: 'Tienda' }, true);
  ids.spec = await page('Build spec de la tienda', SPEC, {
    ...META,
    doc_type: 'build-spec',
    description: 'Alcance, entregables y criterios de la primera versión de la tienda.',
  });
  ids.guide = await page('Agente de soporte', GUIDE, {
    ...META,
    description: 'Qué hace el agente de soporte de la tienda y cómo conectarlo.',
  });
});

test('a build spec makes one ticket per deliverable and shows their progress', async () => {
  await admin.goto(`/folio/p/${ids.spec}`);
  await admin.getByRole('button', { name: 'Create tickets' }).click();
  const wizard = admin.getByRole('dialog');
  await expect(wizard.getByText('Catálogo')).toBeVisible();
  await wizard.getByLabel('Area').selectOption({ label: 'Backend' });
  await wizard.getByLabel('Milestone').selectOption({ label: 'V1' });
  await wizard.getByRole('button', { name: 'Create 2 tickets' }).click();
  await expect(wizard).toBeHidden();

  await admin.reload();
  const progress = admin.getByText('Ticket progress').locator('..').locator('..');
  const keys = progress.getByRole('link', { name: /^AC-\d+$/ });
  await expect(keys).toHaveCount(2);
  await expect(progress.getByText('0 of 2 done')).toBeVisible();

  // Back from Docket: the ticket carries its criterion and links to its deliverable.
  await keys.first().click();
  await expect(admin).toHaveURL(/\/t\/AC-\d+$/);
  await expect(admin.getByText('Veo los productos con su precio')).toBeVisible();
  await expect(
    admin.getByRole('link', { name: 'Build spec de la tienda', exact: true }),
  ).toBeVisible();
  await expect(admin.getByText(/deliverable/)).toBeVisible();

  // Running it again creates nothing new.
  const again = await api<{ items: unknown[] }>(
    'POST',
    `/folio/nodes/${ids.spec}/build-spec/tickets`,
    { project: 'AC', area: 'Backend' },
  );
  expect(again.items).toEqual([]);
});

test("a ticket's Docs panel lists the doc that mentions it", async () => {
  await admin.goto(`/folio/p/${ids.guide}`);
  await expect(admin.getByText('AC-1').first()).toBeVisible();
  await admin.goto('/t/AC-1');
  await expect(
    admin.getByRole('link', { name: 'Agente de soporte', exact: true }).first(),
  ).toBeVisible();
  await expect(admin.getByText(/mentions it/).first()).toBeVisible();
});
