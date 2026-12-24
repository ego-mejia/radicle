import { viewTools } from '../board/card';
import type { Answer, Milestone, Repository, Waves } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { empty, loading, problemBox } from '../ui/pieces';
import { projectOnScreen, rowsByTicket } from '../views/branches';
import { summary, timeline, waveId } from '../views/waves';
import type { State } from './state';

export const milestoneId = ({ project, name }: Pick<Milestone, 'project' | 'name'>): string =>
  JSON.stringify([project, name]);

/** Among those of the project on screen, or of all when it has none: the one with the most tickets
 * in progress; if nobody works on any, the first with work left. */
function currentMilestone(all: Milestone[], project: string | null): Milestone | undefined {
  const mine = all.filter((m) => m.project === project);
  const some = mine.length ? mine : all;
  const [busiest] = some.filter((m) => m.active > 0).sort((a, b) => b.active - a.active);
  return busiest ?? some.find((m) => m.done < m.total) ?? some[0];
}

/** The one someone picked; otherwise the one in progress. */
export const pickMilestone = (
  all: Milestone[],
  picked: string | null,
  project: string | null = null,
): Milestone | undefined =>
  all.find((m) => milestoneId(m) === picked) ?? currentMilestone(all, project);

export function wavesSection(
  state: State,
  milestones: Answer<Milestone[]> | undefined,
  wavesOf: (milestone: Milestone) => Answer<Waves> | undefined,
  branches: Answer<Repository> | undefined,
): Html {
  // Without the branches the milestone could change a moment later.
  if (!milestones || !branches) return loading();
  if (!milestones.ok) return problemBox(milestones.problem);
  const milestone = pickMilestone(milestones.data, state.milestone, projectOnScreen(branches));
  if (!milestone) return empty(t('waves.none'), t('waves.noneHelp'));
  const id = milestoneId(milestone);
  const waves = wavesOf(milestone);
  return html`<div class="row">
      <select id="milestone" class="select" aria-label="${t('ticket.milestone')}">
        ${milestones.data.map((m) => html`<option value="${milestoneId(m)}" ${milestoneId(m) === id && 'selected'}>${state.project ? '' : `${m.project} · `}${m.name}</option>`)}
      </select>
      ${viewTools({ kind: 'waves', project: milestone.project, milestone: milestone.name })}
    </div>
    ${
      !waves
        ? loading()
        : !waves.ok
          ? problemBox(waves.problem)
          : waves.data.waves.length
            ? html`${summary(waves.data, milestone)}${timeline(waves.data, (wave) => !(state.closed[waveId(waves.data, wave)] ?? !wave.current), rowsByTicket(branches))}`
            : empty(t('waves.empty'), t('waves.emptyHelp'))
    }`;
}
