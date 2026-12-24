import { viewTools } from '../board/card';
import type { Answer, Repository } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { branchesTotal, repository, tree } from '../views/branches';

export const branchesSection = (answer: Answer<Repository> | undefined): Html =>
  repository(
    answer,
    (found) =>
      html`<div class="row">
          <p class="grow total">
            ${branchesTotal(found)}
            ${found.prs > 0 && html`<span class="mut">· ${t('branches.prs', { count: found.prs })}</span>`}
          </p>
          ${viewTools({ kind: 'branches' })}
        </div>
        ${tree(found)}`,
  );
