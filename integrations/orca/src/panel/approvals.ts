import type { Answer, Approval, Session } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { ago, empty, loading, problemBox } from '../ui/pieces';
import type { State } from './state';

/** Prompts and skills take effect for every agent, so whoever administers Radicle decides. */
export const canDecide = ({ kind }: Approval, session: Session | null): boolean =>
  (kind !== 'prompt' && kind !== 'skill') || session?.admin === true;

function buttons(approval: Approval, state: State): Html {
  const { id, kind, decide } = approval;
  const asked = state.deciding?.id === id ? state.deciding : null;
  if (!decide) {
    const label = kind === 'docs' ? t('approvals.read') : t('approvals.answer');
    const path = kind === 'docs' ? '/folio/approvals' : '/approvals';
    return html`<button class="btn" data-a="open" data-path="${path}">${label}</button>`;
  }
  if (!canDecide(approval, state.session)) {
    return html`<span class="mut">${t('approvals.admin')}</span>`;
  }
  if (!asked) {
    return html`<button
        class="btn lime"
        data-a="decide"
        data-id="${id}"
        data-approve="1"
        data-focus="yes-${id}"
      >
        ${t('approvals.approve')}
      </button>
      <button class="btn" data-a="decide" data-id="${id}" data-focus="no-${id}">
        ${t('approvals.reject')}
      </button>
      <button class="btn ghost" data-a="open" data-path="/approvals">
        ${t('approvals.see')}
      </button>`;
  }
  const { approve } = asked;
  return html`${
      kind === 'flow'
        ? html`<label class="note"
            ><span>${t(approve ? 'approvals.note' : 'approvals.missing')}</span
            ><textarea id="note" maxlength="2000"></textarea>
          </label>`
        : html`<p>${t(approve ? 'approvals.sure' : 'approvals.sureNot')}</p>`
    }<button class="btn ${approve ? 'lime' : ''}" id="confirm" data-a="confirm" data-id="${id}">
      ${t(approve ? 'approvals.approve' : 'approvals.reject')}
    </button>
    <button class="btn ghost" data-a="cancel">${t('approvals.cancel')}</button>`;
}

export function approvalsSection(state: State, answer: Answer<Approval[]> | undefined): Html {
  if (!answer) return loading();
  if (!answer.ok) return problemBox(answer.problem);
  if (!answer.data.length) return empty(t('approvals.empty'), t('approvals.emptyHelp'));
  return html`${answer.data.map(
    (approval) =>
      html`<article class="approval">
        <p class="top">
          <b>${t(`approvals.kind.${approval.kind}`)}</b
          ><span>${approval.who && `${approval.who}, `}${ago(approval.at)}</span>
        </p>
        <h3>${approval.title}</h3>
        ${approval.note && html`<p class="said">${approval.note}</p>`}
        <div class="acts">${buttons(approval, state)}</div>
      </article>`,
  )}`;
}
