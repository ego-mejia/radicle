import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Input, Select, Textarea } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import {
  createUiElement,
  UI_CATEGORIES,
  type NewUiElement,
} from '../../../../services/api/folioUi';
import * as S from './style';

type Props = { space: string; onClose: () => void };

/** Name a new UI element: it opens in the editor with its sections ready to fill in. */
export function NewElementDialog({ space, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const create = useMutation({
    mutationFn: () =>
      createUiElement(space, {
        title: title.trim(),
        category: (category || null) as NewUiElement['category'],
        description: description.trim() || null,
        language: i18n.language.startsWith('es') ? 'es' : 'en',
      }),
    onSuccess: async ({ node }) => {
      onClose();
      await navigate({
        to: '/folio/p/$page/edit',
        params: { page: `${node.id}-${node.slug}` },
      });
    },
  });
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('folio.ui.new.title')}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            type="submit"
            form="new-ui-element"
            disabled={!title.trim() || create.isPending}
          >
            {t('common.create')}
          </Button>
        </>
      }
    >
      <S.Form
        id="new-ui-element"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) create.mutate();
        }}
      >
        <Field
          label={t('folio.ui.new.name')}
          error={create.error ? errorMessage(create.error) : null}
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('folio.ui.new.namePlaceholder')}
            maxLength={200}
            autoFocus
            required
          />
        </Field>
        <Field label={t('folio.ui.category')}>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('folio.publish.choose')}</option>
            {UI_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`folio.ui.categories.${c}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t('folio.publish.description')} hint={t('folio.ui.new.descriptionHint')}>
          <Textarea
            rows={2}
            value={description}
            maxLength={400}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <S.Hint>{t('folio.ui.new.next')}</S.Hint>
      </S.Form>
    </Modal>
  );
}
