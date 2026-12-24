import { assert, test } from 'orca/testing';
import en from '../locales/en';
import es from '../locales/es';
import { html } from './html';
import { currentLocale, setLocale, t } from './i18n';

test('escapes what is not markup, inside text and attributes', () => {
  const title = `<img src=x onerror="alert('1')"> & más`;
  assert.equal(
    html`<b title="${title}">${title}</b>`.text,
    '<b title="&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt; &amp; más">' +
      '&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt; &amp; más</b>',
  );
});

test('joins lists, keeps zero and leaves out what is not there', () => {
  const items = ['a', '<b>'].map((text) => html`<li>${text}</li>`);
  assert.equal(html`${items}${0}${null}${undefined}${false}`.text, '<li>a</li><li>&lt;b&gt;</li>0');
});

test('says texts in English or Spanish, with their values and counts', () => {
  setLocale('es-MX');
  assert.equal(currentLocale(), 'es-MX');
  assert.equal(t('ticket.prompt', { key: 'PA-1' }), 'Trabaja en PA-1 de Radicle');
  setLocale('fr');
  assert.equal(t('ticket.prompt', { key: 'PA-1' }), 'Work on PA-1 in Radicle');
});

test('both languages have the same texts and the same values in them', () => {
  const flat = (at: object, path = ''): [string, string][] =>
    Object.entries(at).flatMap(([key, value]) =>
      typeof value === 'string'
        ? [[path + key, [...value.matchAll(/\{\w+\}| \| /g)].map(String).sort().join()]]
        : flat(value as object, `${path}${key}.`),
    );
  assert.deepEqual(flat(es), flat(en));
});
