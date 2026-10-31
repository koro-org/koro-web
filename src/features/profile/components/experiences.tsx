'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import {
  useCreateMyExperience,
  useDeleteMyExperience,
  useUpdateMyExperience,
} from '@/lib/api/generated/endpoints/students/students';
import type { StudentExperienceDTO } from '@/lib/api/generated/model';
import {
  CreateMyExperienceBody,
  UpdateMyExperienceBody,
} from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Profil deneyimleri: ekle (`createMyExperience`), düzenle (`updateMyExperience`, kısmi; boş metin temizler, boş
 * bitiş "devam ediyor"), sil (`deleteMyExperience`, kalıcı). Sınır (50) ve kulüp rolünün görünürlüğü Go'da.
 */
const C = CreateMyExperienceBody.shape;
const U = UpdateMyExperienceBody.shape;
const KINDS = C.kind.options;

const createSchema = z.object({
  kind: C.kind,
  title: filled(C.title),
  organization_name: blankAsUndefined(C.organization_name),
  start_month: C.start_month,
  end_month: blankAsUndefined(C.end_month),
  description: blankAsUndefined(C.description),
});

const updateSchema = z.object({
  kind: U.kind.unwrap(),
  title: filled(U.title.unwrap()),
  organization_name: U.organization_name.unwrap(),
  start_month: U.start_month.unwrap(),
  end_month: U.end_month.unwrap(),
  description: U.description.unwrap(),
});

const EMPTY = {
  kind: 'internship',
  title: '',
  organization_name: '',
  start_month: '',
  end_month: '',
  description: '',
} as const;

function useExperienceLabels() {
  const t = useTranslations('profile.experiences');
  return {
    kind: t('kind'),
    title: t('titleField'),
    organization_name: t('organization'),
    start_month: t('startMonth'),
    end_month: t('endMonth'),
    description: t('description'),
  };
}

function ExperienceFields() {
  const t = useTranslations('profile.experiences');
  return (
    <>
      <SelectField
        name="kind"
        options={KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))}
        required
      />
      <TextField name="title" required />
      <TextField name="organization_name" />
      <TextField name="start_month" type="month" hint={t('monthHint')} required />
      <TextField name="end_month" type="month" hint={t('endMonthHint')} />
      <TextAreaField name="description" />
    </>
  );
}

export function Experiences({ items }: { items: readonly StudentExperienceDTO[] }) {
  const t = useTranslations('profile.experiences');
  return (
    <section aria-labelledby="experiences-title">
      <h2 id="experiences-title">{t('title')}</h2>
      {items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {items.map((item) => (
          <CardListItem key={item.experience_id}>
            <ExperienceItem item={item} />
          </CardListItem>
        ))}
      </CardList>
      <AddExperience />
    </section>
  );
}

function ExperienceItem({ item }: { item: StudentExperienceDTO }) {
  const t = useTranslations('profile.experiences');
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const { mutateAsync: remove } = useDeleteMyExperience();
  return (
    <article aria-labelledby={`experience-${item.experience_id}`}>
      <h3 id={`experience-${item.experience_id}`}>{item.title}</h3>
      <p>
        {t(`kinds.${item.kind}`)}
        {item.organization_name ? ` · ${item.organization_name}` : null}
      </p>
      <p>{t('period', { start: item.start_month, end: item.end_month ?? t('ongoing') })}</p>
      {item.description ? <p>{item.description}</p> : null}
      {editing ? (
        <EditExperience item={item} onClose={() => setEditing(false)} />
      ) : (
        <p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('edit')}
          </button>{' '}
          <ActionButton
            run={async () => okData(await remove({ experienceId: item.experience_id }))}
            onDone={() => router.refresh()}
            confirm={t('deleteConfirm')}
          >
            {t('delete')}
          </ActionButton>
        </p>
      )}
    </article>
  );
}

function EditExperience({ item, onClose }: { item: StudentExperienceDTO; onClose: () => void }) {
  const t = useTranslations('profile.experiences');
  const router = useRouter();
  const guard = useStepUpGuard();
  const labels = useExperienceLabels();
  const { mutateAsync } = useUpdateMyExperience();
  const form = useApiForm(updateSchema, {
    kind: item.kind,
    title: item.title,
    organization_name: item.organization_name ?? '',
    start_month: item.start_month,
    end_month: item.end_month ?? '',
    description: item.description ?? '',
  });
  const id = `experience-edit-${item.experience_id}`;
  return (
    <ApiForm
      id={id}
      form={form}
      labels={labels}
      submit={(values) =>
        guard(async () =>
          okData(
            await mutateAsync({
              experienceId: item.experience_id,
              data: dirtyValues(values, form.formState.dirtyFields),
            }),
          ),
        )
      }
      onSuccess={() => {
        onClose();
        router.refresh();
      }}
    >
      <ExperienceFields />
      <SubmitButton>{t('save')}</SubmitButton>{' '}
      <button type="button" onClick={onClose} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

function AddExperience() {
  const t = useTranslations('profile.experiences');
  const router = useRouter();
  const guard = useStepUpGuard();
  const labels = useExperienceLabels();
  const { mutateAsync } = useCreateMyExperience();
  const form = useApiForm(createSchema, EMPTY);
  return (
    <SectionCard aria-labelledby="experience-add-heading">
      <h3 id="experience-add-heading">{t('addTitle')}</h3>
      <ApiForm
        id="experience-add"
        form={form}
        labels={labels}
        submit={(data) => guard(async () => okData(await mutateAsync({ data })))}
        onSuccess={() => {
          form.reset(EMPTY);
          router.refresh();
        }}
      >
        <ExperienceFields />
        <SubmitButton>{t('add')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
