import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing';
import { parseAddress } from '../address';
import * as main from '../worker';
import { fakeRadicle, type FakeRadicle } from './fakeRadicle';

const ME = { handle: 'monica', display_name: 'Mónica', is_instance_admin: true };
let radicle: FakeRadicle | undefined;

afterEach(async () => {
  await radicle?.close();
  radicle = undefined;
});

test('keeps the address with its token once Radicle accepts them', async () => {
  radicle = await fakeRadicle({ 'GET /me': { body: ME } });
  const host = mockHost();
  const worker = await mountWorker(main, { host });

  assert.deepEqual(await worker.request('session.get'), {
    ok: false,
    problem: { kind: 'disconnected' },
  });
  const session = {
    ok: true,
    data: { url: radicle.url, handle: 'monica', name: 'Mónica', admin: true },
  };
  const typed = { url: `${radicle.url}/`, token: ' rdc_good\n' };
  assert.deepEqual(await worker.request('session.connect', typed), session);
  assert.deepEqual(JSON.parse(String(host.data().secrets.connection)), {
    url: radicle.url,
    token: 'rdc_good',
  });
  assert.deepEqual(await worker.request('session.get'), session);

  assert.deepEqual(await worker.request('session.disconnect'), { ok: true, data: true });
  assert.deepEqual(host.data().secrets, {});
  assert.deepEqual(worker.refusals, []);
});

test('says what is wrong and keeps nothing', async () => {
  radicle = await fakeRadicle({ 'GET /me': { body: ME } });
  const { url } = radicle;
  const host = mockHost();
  const worker = await mountWorker(main, { host });
  const attempt = (input: { url: string; token: string }) =>
    worker.request('session.connect', input);

  assert.deepEqual(await attempt({ url, token: 'rdc_old' }), {
    ok: false,
    problem: { kind: 'token', url },
  });
  assert.deepEqual(await attempt({ url, token: 'rdc_good rdc_good' }), {
    ok: false,
    problem: { kind: 'token', url },
  });
  assert.deepEqual(await attempt({ url: 'http://radicle.example.com', token: 'rdc_good' }), {
    ok: false,
    problem: { kind: 'address' },
  });
  await radicle.close();
  radicle = undefined;
  assert.deepEqual(await attempt({ url, token: 'rdc_good' }), {
    ok: false,
    problem: { kind: 'offline', url },
  });
  assert.deepEqual(host.data().secrets, {});
});

test('does not follow a redirect nor take another page for Radicle', async () => {
  radicle = await fakeRadicle({
    'GET /me': { status: 302, headers: { location: 'https://example.com/me' } },
  });
  const worker = await mountWorker(main, { host: mockHost() });
  const input = { url: radicle.url, token: 'rdc_good' };
  const offline = { ok: false, problem: { kind: 'offline', url: radicle.url } };
  assert.deepEqual(await worker.request('session.connect', input), offline);
  await radicle.close();

  radicle = await fakeRadicle({ 'GET /me': { text: '<!doctype html>' } });
  assert.deepEqual(await worker.request('session.connect', { ...input, url: radicle.url }), {
    ok: false,
    problem: { kind: 'offline', url: radicle.url },
  });
});

test('takes http only on this machine or the local network', () => {
  assert.equal(parseAddress('127.0.0.1:47800'), 'http://127.0.0.1:47800');
  assert.equal(parseAddress(' http://192.168.1.20:8000/ '), 'http://192.168.1.20:8000');
  assert.equal(parseAddress('http://172.20.0.4'), 'http://172.20.0.4');
  assert.equal(
    parseAddress('https://tickets.example.com/radicle/'),
    'https://tickets.example.com/radicle',
  );
  assert.equal(parseAddress('http://172.40.0.4'), null);
  assert.equal(parseAddress('http://example.com'), null);
  assert.equal(parseAddress('https://user:pass@example.com'), null);
  assert.equal(parseAddress('ftp://127.0.0.1'), null);
  assert.equal(parseAddress('not an address'), null);
});
