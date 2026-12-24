import type { Problem } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { problemOf } from '../ui/pieces';

export const DEFAULT_ADDRESS = 'http://127.0.0.1:47800';

/** The Mac app's owner has no password, so the browser would only show them a sign in. */
export const opensInBrowser = (address: string): boolean => address.trim() !== DEFAULT_ADDRESS;

/** Says how to get a token and asks for it, with what was wrong with the last one. */
export function connectView({ problem, url }: { problem: Problem | null; url: string }): Html {
  const wrong = problem && problem.kind !== 'disconnected' ? problemOf(problem) : null;
  return html`<form id="connect" class="connect" novalidate>
    <h1>${t('connect.title')}</h1>
    <p>${t('connect.help')}</p>
    ${wrong && html`<div class="wrong" role="alert"><b>${wrong.title}</b>${wrong.help}</div>`}
    <h2>${t('connect.how')}</h2>
    <ol>
      <li>${t('connect.step1')}</li>
      <li>${t('connect.step2')}</li>
      <li>${t('connect.step3')}</li>
      <li>${t('connect.step4')}</li>
    </ol>
    <label for="token">${t('connect.token')}</label>
    <input
      id="token"
      name="token"
      type="password"
      spellcheck="false"
      autocomplete="off"
      aria-describedby="token-hint"
    />
    <small id="token-hint">${t('connect.kept')}</small>
    <label for="url">${t('connect.address')}</label>
    <input
      id="url"
      name="url"
      value="${url}"
      spellcheck="false"
      autocomplete="off"
      aria-describedby="url-hint"
    />
    <small id="url-hint">${t('connect.addressHint')}</small>
    <button class="btn lime" type="submit">${t('connect.submit')}</button>
    <button class="btn ghost" type="button" data-a="profile" ${opensInBrowser(url) ? '' : 'hidden'}>
      ${t('connect.profile')}
    </button>
  </form>`;
}

/** Radicle was connected and stopped answering: retry first, change the connection second. */
export function offlineView(problem: Problem): Html {
  const { title, help } = problemOf(problem);
  return html`<div class="empty" role="alert">
    <b>${title}</b>${help}
    <div>
      <button class="btn lime" data-a="refresh">${t('problem.retry')}</button>
      <button class="btn ghost" data-a="change">${t('problem.change')}</button>
    </div>
  </div>`;
}
