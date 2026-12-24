import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input, Select, Textarea } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { spaceKeys } from '../../../../services/api/folioSpaces';
import {
  saveVisual,
  VISUAL_KINDS,
  visualKeys,
  type VisualKind,
} from '../../../../services/api/folioVisuals';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import { tagsFrom } from '../BlockPanel/components/AboutFields/tags';
import { Diagram } from '../Diagram';
import { Chip, Chips } from '../UiCatalog/style';
import { VisualFrame } from '../VisualFrame';
import { readCode, titleOf, type Source } from './source';
import * as S from './style';

const ACCEPT = '.svg,.html,.htm,.mmd,.png,.jpg,.jpeg,.webp,.gif';
const SHORTEST = 40; // as any page's description

type Props = { space: string; onClose: () => void };

/** Keep a visual on its own (RAD-204): a file or its code, seen before saving, with what it
 * shows, its project, kind and tags. Who and when fill themselves in. */
export function NewVisualDialog({ space, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source>({ code: '' });
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [project, setProject] = useState('');
  const [picked, setPicked] = useState<VisualKind | null>(null);
  const [tags, setTags] = useState('');
  const { data: projects = [] } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(),
  });
  const picture = 'file' in source ? source.picture : null;
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture)), [picture]);

  const read = 'code' in source ? readCode(source.code) : null;
  const guessed: VisualKind | null = picture ? 'image' : (read?.kind ?? null);
  const kind = read?.fixed ? read.kind : (picked ?? guessed);
  const unreadable = 'code' in source && source.code.trim() !== '' && !read;
  const long = description.trim().length;
  const ready = guessed !== null && title.trim() !== '' && long >= SHORTEST;

  const take = async (file: File | undefined) => {
    if (!file) return;
    const name = titleOf(file.name);
    if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
      setSource({ file, picture: URL.createObjectURL(file) });
      setTitle((now) => now || name);
      return;
    }
    const code = await file.text();
    setSource({ code });
    setTitle((now) => now || readCode(code)?.title || name);
  };

  const save = useMutation({
    mutationFn: () =>
      saveVisual(space, {
        title: title.trim(),
        description: description.trim(),
        content: 'file' in source ? source.file : (read?.code ?? ''),
        kind: read?.fixed ? null : picked,
        tags: tagsFrom(tags).join(','),
        project,
        language: i18n.language.startsWith('es') ? 'es' : 'en',
      }),
    onSuccess: async ({ published }) => {
      toast(t(published ? 'folio.visuals.new.saved' : 'folio.visuals.new.sent'));
      onClose();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: visualKeys.all }),
        queryClient.invalidateQueries({ queryKey: spaceKeys.overview(space) }),
      ]);
    },
  });

  return (
    <Modal
      open
      width={880}
      onOpenChange={(open) => !open && onClose()}
      title={t('folio.sections.visuals.cta')}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            type="submit"
            form="new-visual"
            disabled={!ready || save.isPending}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <S.Form
        id="new-visual"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) save.mutate();
        }}
      >
        <S.Side
          onDragOver={(e: DragEvent) => e.preventDefault()}
          onDrop={(e: DragEvent) => {
            e.preventDefault();
            void take(e.dataTransfer.files[0]);
          }}
        >
          <S.Stage aria-label={t('folio.editor.panel.preview')} role="group">
            {picture ? (
              <img src={picture} alt={title} />
            ) : read?.block?.type === 'diagram' ? (
              <Diagram source={String(read.block.attrs?.source)} />
            ) : read?.block ? (
              <VisualFrame code={read.code} description={description || title} />
            ) : (
              <S.Empty>{t(read ? 'folio.visuals.new.chart' : 'folio.visuals.new.drop')}</S.Empty>
            )}
          </S.Stage>
          <input
            ref={picker}
            type="file"
            accept={ACCEPT}
            aria-label={t('folio.visuals.new.file')}
            hidden
            onChange={(e) => {
              void take(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button type="button" onClick={() => picker.current?.click()}>
            <Upload aria-hidden />
            {t('folio.visuals.new.file')}
          </Button>
          <Field
            label={t('folio.visuals.new.code')}
            error={unreadable ? t('folio.visuals.new.unreadable') : null}
          >
            <S.Code
              rows={5}
              spellCheck={false}
              value={'code' in source ? source.code : ''}
              placeholder={'<svg viewBox="0 0 320 120">…</svg>'}
              onChange={(e) => setSource({ code: e.target.value })}
            />
          </Field>
        </S.Side>
        <S.Side>
          <Field label={t('folio.visuals.new.title')}>
            <Input
              value={title}
              maxLength={200}
              required
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field
            label={t('folio.publish.description')}
            hint={
              long < SHORTEST
                ? t('folio.visuals.new.missing', { count: SHORTEST - long })
                : t('folio.visuals.new.descriptionHint')
            }
          >
            <Textarea
              rows={3}
              value={description}
              maxLength={400}
              required
              placeholder={t('folio.visuals.new.descriptionPlaceholder')}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field label={t('folio.searchPage.project')}>
            <Select value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">{t('folio.visuals.new.noProject')}</option>
              {projects.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.key} · {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('folio.searchPage.kind')} group>
            <Chips>
              {VISUAL_KINDS.map((k) => (
                <Chip
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  disabled={read?.fixed && kind !== k}
                  onClick={() => setPicked(k)}
                >
                  {t(`blocks.visuals.kinds.${k}`)}
                </Chip>
              ))}
            </Chips>
          </Field>
          <Field label={t('folio.visuals.new.tags')} hint={t('folio.visuals.new.tagsHint')}>
            <Input
              value={tags}
              placeholder={t('folio.visuals.new.tagsPlaceholder')}
              onChange={(e) => setTags(e.target.value)}
            />
          </Field>
          <S.Hint>{t('folio.visuals.new.rest', { name: me?.display_name ?? '' })}</S.Hint>
          <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
        </S.Side>
      </S.Form>
    </Modal>
  );
}
