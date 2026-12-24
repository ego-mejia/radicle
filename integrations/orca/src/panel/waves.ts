import { viewTools } from '../board/card';
import type { Answer, Milestone, Waves } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { empty, loading, problemBox } from '../ui/pieces';
import { summary, timeline, waveId } from '../views/waves';
import type { State } from './state';

export const milestoneId = ({ project, name }: Pick<Milestone, 'project' | 'name'>): string =>
  JSON.stringify([project, name]);

/** The one someone picked; otherwise the first with work left. */
export function pickMilestone(all: Milestone[], picked: string | null): Milestone | undefined {
  return all.find((m) => milestoneId(m) === picked) ?? all.find((m) => m.done < m.total) ?? all[0];
}

export function wavesSection(
  state: State,
  milestones: Answer<Milestone[]> | undefined,
  wavesOf: (milestone: Milestone) => Answer<Waves> | undefined,
): Html {
  if (!milestones) return loading();
  if (!milestones.ok) return problemBox(milestones.problem);
  const milestone = pickMilestone(milestones.data, state.milestone);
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
            ? html`${summary(waves.data, milestone)}${timeline(waves.data, (wave) => !(state.closed[waveId(waves.data, wave)] ?? !wave.current))}`
            : empty(t('waves.empty'), t('waves.emptyHelp'))
    }`;
}
