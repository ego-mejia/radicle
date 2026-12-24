import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../../../components/ui/Field';
import { Input, Select, Textarea } from '../../../../../../components/ui/Input';
import { VISUAL_KINDS } from '../../../../../../services/api/folioVisuals';
import { fetchProjects, projectKeys } from '../../../../../../services/api/projects';
import { tagsFrom } from './tags';
import * as S from './style';

type Attrs = Record<string, unknown>;
type Props = {
  attrs: Attrs;
  onChange: (next: Attrs) => void;
  /** The attribute that says what it shows: an image's is its alternative text. */
  says?: 'description' | 'alt';
  /** An image or an SVG can be of anything; a diagram and a chart are what they are. */
  withKind?: boolean;
};

/** What makes a visual easy to find (RAD-204): what it shows, its kind, project and tags. */
export function AboutFields({ attrs, onChange, says = 'description', withKind }: Props) {
  const { t } = useTranslation();
  // As typed; the block keeps the tags it holds.
  const [tags, setTags] = useState(() => ((attrs.tags as string[] | null) ?? []).join(', '));
  const { data: projects = [] } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(),
  });
  const project = String(attrs.project ?? '');
  const known = projects.some((p) => p.key === project);
  return (
    <>
      <Field
        label={t('folio.editor.panel.description')}
        hint={t('folio.editor.panel.descriptionHint')}
      >
        <Textarea
          rows={2}
          value={String(attrs[says] ?? '')}
          onChange={(e) =>
            // A Visual can't be without it: it stays as an empty text while they write.
            onChange({ [says]: e.target.value || (withKind && says === 'description' ? '' : null) })
          }
        />
      </Field>
      <S.Row>
        {withKind && (
          <Field label={t('folio.searchPage.kind')}>
            <Select
              value={String(attrs.kind ?? '')}
              onChange={(e) => onChange({ kind: e.target.value || null })}
            >
              <option value="">{t('folio.editor.panel.kindAuto')}</option>
              {VISUAL_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`blocks.visuals.kinds.${k}`)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t('folio.searchPage.project')}>
          <Select value={project} onChange={(e) => onChange({ project: e.target.value || null })}>
            <option value="">{t('folio.visuals.new.noProject')}</option>
            {project && !known && <option value={project}>{project}</option>}
            {projects.map((p) => (
              <option key={p.key} value={p.key}>
                {p.key} · {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('folio.visuals.new.tags')}>
          <Input
            value={tags}
            placeholder={t('folio.visuals.new.tagsPlaceholder')}
            onChange={(e) => {
              setTags(e.target.value);
              const kept = tagsFrom(e.target.value);
              onChange({ tags: kept.length ? kept : null });
            }}
          />
        </Field>
      </S.Row>
    </>
  );
}
