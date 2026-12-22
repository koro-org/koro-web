'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import {
  adminCreateSkill,
  adminListSkills,
  adminUpdateSkill,
} from '@/lib/api/generated/endpoints/directory/directory';
import type {
  AdminListSkillsParams,
  AdminSkillDTO,
  AdminSkillList,
} from '@/lib/api/generated/model';
import {
  AdminCreateSkillBody,
  AdminUpdateSkillBody,
} from '@/lib/api/generated/zod/directory/directory.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { ToggleSection } from '../../components/toggle-section';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Yetkinlik taksonomisi (03 §5.3 `directory.skill.manage`, pad; WEB-015, WEB-020). Liste yönetim ucundan
 * (`adminListSkills`, BE-128: iki dil adı, pasifler dahil). Güncellemede boş bırakılan ad değişmez; "etkin" kutusu
 * becerinin güncel durumuyla açılır, kaldırılırsa beceri pasifleşir (silinmez), işaretlenirse yeniden etkinleşir. Slug değişmez (409 `directory.skill_slug_taken`).
 */
const C = AdminCreateSkillBody.shape;
const U = AdminUpdateSkillBody.shape;
const CATEGORIES = C.category.options;

function useCategoryOptions() {
  const t = useTranslations('profile.skillCategories');
  return CATEGORIES.map((value) => ({ value, label: t.has(value) ? t(value) : value }));
}

export function SkillList({
  params,
  first,
}: {
  params: AdminListSkillsParams;
  first: AdminSkillList;
}) {
  const t = useTranslations('admin.skills');
  const tCategories = useTranslations('profile.skillCategories');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<AdminSkillDTO>(first, (cursor) =>
    adminListSkills({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((skill) => (
          <CardListItem key={skill.skill_id}>
            <p>
              {skill.name_tr}
              {skill.name_en ? ` / ${skill.name_en}` : null} · <code>{skill.slug}</code> ·{' '}
              {tCategories.has(skill.category) ? tCategories(skill.category) : skill.category}
              {skill.is_active ? null : ` · ${t('inactive')}`}
            </p>{' '}
            <ToggleSection label={t('edit', { name: skill.name_tr })} className="whitespace-normal">
              {(close) => (
                <UpdateSkillForm
                  skill={skill}
                  onCancel={close}
                  onDone={(name) => {
                    setNotice(t('updated', { name }));
                    close();
                    router.refresh();
                  }}
                />
              )}
            </ToggleSection>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

const updateSchema = z.object({
  name_tr: blankAsUndefined(U.name_tr),
  name_en: blankAsUndefined(U.name_en),
  category: U.category.unwrap(),
  is_active: z.boolean(),
});

function UpdateSkillForm({
  skill,
  onCancel,
  onDone,
}: {
  skill: AdminSkillDTO;
  onCancel: () => void;
  onDone: (name: string) => void;
}) {
  const t = useTranslations('admin.skills');
  const categories = useCategoryOptions();
  const guard = useStepUpGuard();
  const form = useApiForm(updateSchema, {
    name_tr: '',
    name_en: '',
    category: skill.category,
    is_active: skill.is_active,
  });
  return (
    <ApiForm
      id={`skill-${skill.skill_id}`}
      form={form}
      labels={{
        name_tr: t('nameTr'),
        name_en: t('nameEn'),
        category: t('category'),
        is_active: t('isActive'),
      }}
      submit={(values) =>
        guard(async () => {
          const dirty = form.formState.dirtyFields;
          const body = {
            ...(values.name_tr ? { name_tr: values.name_tr } : {}),
            ...(values.name_en ? { name_en: values.name_en } : {}),
            ...(dirty.category ? { category: values.category } : {}),
            ...(dirty.is_active ? { is_active: values.is_active } : {}),
          };
          return okData(await adminUpdateSkill(skill.skill_id, body));
        })
      }
      onSuccess={(result) => onDone(result.name_tr)}
    >
      <TextField name="name_tr" hint={t('unchangedHint')} />
      <TextField name="name_en" hint={t('unchangedHint')} />
      <SelectField name="category" options={categories} required />
      <CheckboxField name="is_active" hint={t('isActiveHint')} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}

const createSchema = z.object({
  slug: C.slug,
  name_tr: filled(C.name_tr),
  name_en: blankAsUndefined(C.name_en),
  category: C.category,
});

export function CreateSkillForm() {
  const t = useTranslations('admin.skills');
  const categories = useCategoryOptions();
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [created, setCreated] = useState<string>();
  const form = useApiForm(createSchema, { slug: '', name_tr: '', name_en: '' });
  return (
    <SectionCard aria-labelledby="admin-create-skill-title">
      <h2 id="admin-create-skill-title">{t('createTitle')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {created ? t('created', { name: created }) : null}
      </p>
      <ApiForm
        id="admin-create-skill"
        form={form}
        labels={{
          slug: t('slug'),
          name_tr: t('nameTr'),
          name_en: t('nameEn'),
          category: t('category'),
        }}
        submit={(body) =>
          guard(async () =>
            okData(await adminCreateSkill(body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={(skill) => {
          idempotency.reset();
          setCreated(skill.name_tr);
          form.reset();
          router.refresh();
        }}
      >
        <TextField
          name="slug"
          hint={t('slugHint')}
          autoCapitalize="off"
          spellCheck={false}
          required
        />
        <TextField name="name_tr" required />
        <TextField name="name_en" />
        <SelectField name="category" empty={t('chooseCategory')} options={categories} required />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
