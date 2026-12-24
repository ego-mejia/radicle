import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ViewRange } from '../../../../components/blocks/spec';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input, Select } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import type { ViewDraft } from '../../../../services/api/customViews';

type Details = Pick<ViewDraft, 'title' | 'description' | 'range' | 'query'>;
type Props = {
  title: string;
  start: Details;
  busy: boolean;
  error?: string;
  onSave: (details: Details) => void;
  onClose: () => void;
};

/** What a view is called, what it is for, how it opens and which tickets it looks at. */
export function ViewDetails({ title, start, busy, error, onSave, onClose }: Props) {
  const { t } = useTranslation();
  const [details, setDetails] = useState(start);
  const set = (changes: Partial<Details>) => setDetails({ ...details, ...changes });
  const form = 'custom-view-details';
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      width={480}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form={form}
            variant="primary"
            disabled={!details.title.trim() || busy}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (details.title.trim()) onSave({ ...details, query: details.query?.trim() || null });
        }}
      >
        <Field label={t('customViews.details.name')} hint={t('customViews.details.nameHint')}>
          <Input
            autoFocus
            maxLength={120}
            value={details.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </Field>
        <Field label={t('customViews.details.about')}>
          <Input
            maxLength={500}
            value={details.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </Field>
        <Field label={t('customViews.details.range')}>
          <Select
            value={details.range}
            onChange={(e) => set({ range: e.target.value as ViewRange })}
          >
            <option value="week">{t('blocks.builder.ranges.week')}</option>
            <option value="month">{t('blocks.builder.ranges.month')}</option>
          </Select>
        </Field>
        <Field label={t('customViews.details.query')} hint={t('customViews.details.queryHint')}>
          <Input
            maxLength={1000}
            value={details.query ?? ''}
            onChange={(e) => set({ query: e.target.value })}
          />
        </Field>
      </form>
      <FormError>{error}</FormError>
    </Modal>
  );
}
