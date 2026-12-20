import { expect, test, type Page } from '@playwright/test';

/**
 * RAD-156, the / menu: it opens at the start of a line, after a space and after punctuation,
 * and the + on an empty line opens it too. Runs in Chromium and in WebKit (the engine of the
 * Mac app). Signs in as the suite's admin; GUMBALL_FACTORY_E2E_EMAIL and _PASSWORD point it at
 * another instance's admin.
 */
test.describe.configure({ mode: 'serial' });

const ADMIN = {
  email: process.env.GUMBALL_FACTORY_E2E_EMAIL ?? 'fernando@example.com',
  password: process.env.GUMBALL_FACTORY_E2E_PASSWORD ?? 'e2e-password-1',
};
const RUN = Date.now().toString(36).slice(-5);

let admin: Page;
let space = '';

async function api<T = unknown>(method: string, url: string, body?: unknown) {
  return admin.evaluate(
    async ({ method, url, body }) => {
      const csrf = document.cookie.match(/gumball_factory_csrf=([^;]+)/)?.[1] ?? '';
      const r = await fetch(`/api/v1${url}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await r.text();
      if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${text}`);
      return (text ? JSON.parse(text) : null) as T;
    },
    { method, url, body },
  );
}

test.beforeAll(async ({ browser, browserName }) => {
  admin = await (await browser.newContext()).newPage();
  await admin.goto('/login');
  await admin.getByLabel('Email').fill(ADMIN.email);
  await admin.getByLabel('Password').fill(ADMIN.password);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await admin.waitForURL((u) => !u.pathname.startsWith('/login'));
  space = `sl${browserName.slice(0, 2)}${RUN}`;
  await api('POST', '/folio/spaces', { key: space, name: `Slash ${RUN}`, description: 'Pruebas.' });
});

test.afterAll(async () => {
  await admin?.context().close();
});

const menu = () => admin.getByRole('listbox', { name: /blocks/i });

/** A new empty page in the editor, with the cursor on its first line. */
async function openEditor(title: string) {
  const node = await api<{ id: string }>('POST', '/folio/nodes', {
    space,
    kind: 'page',
    title,
    parent: null,
  });
  await admin.goto(`/folio/p/${node.id}/edit`);
  const body = admin.locator('.ProseMirror').last();
  await body.click();
  return body;
}

test('the / menu opens at the start of a line, after a space and after punctuation', async () => {
  await openEditor('Notas de Mónica');
  for (const before of ['', 'Hola ', 'Listo.']) {
    await admin.keyboard.press('Enter');
    await admin.keyboard.type(`${before}/`);
    await expect(menu()).toBeVisible();
    await admin.keyboard.press('Escape');
    await expect(menu()).toBeHidden();
  }
  // Inside a word it stays text.
  await admin.keyboard.press('Enter');
  await admin.keyboard.type('y/o');
  await expect(menu()).toBeHidden();
});

test('the + on an empty line opens the menu and inserts the block', async () => {
  const body = await openEditor('Pendientes de Mónica');
  await admin.getByRole('button', { name: 'Insert a block (/)' }).click();
  await expect(menu()).toBeVisible();
  await admin.keyboard.type('Heading 2');
  await admin.keyboard.press('Enter');
  await admin.keyboard.type('Pendientes');
  await expect(body.locator('h2', { hasText: 'Pendientes' })).toBeVisible();
});
