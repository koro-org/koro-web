'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import { usePutMySkills } from '@/lib/api/generated/endpoints/students/students';
import type { StudentSkillDTO } from '@/lib/api/generated/model';
import {
  PutMySkillsBody,
  putMySkillsBodyItemsItemLevelMax,
} from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

import type { SkillOption } from '../catalog';
import { skillName } from '../skills';

/**
 * Beceriler (`putMySkills`): liste bütünüyle değişir (en çok 30, yalnız katalogdaki etkin beceriler; Go denetler:
 * `directory.unknown_skill`). Düzey isteğe bağlı (1–5). Adlar okurun dilindeki public katalogdan (`loadSkillCatalog`);
 * katalogda bulunamayan beceri profilin kendi adıyla (`StudentSkillDTO.name`, BE-123; Türkçe), o da boşsa (katalogdan
 * kalkmış) kimliğiyle gösterilir (`skillName`).
 */
const ITEM = PutMySkillsBody.shape.items.element.shape;
const LEVELS = Array.from({ length: putMySkillsBodyItemsItemLevelMax }, (_, i) => String(i + 1));

const schema = z.object({
  items: z.array(
    z.object({
      skill_id: ITEM.skill_id,
      level: blankAsUndefined(z.coerce.number().pipe(ITEM.level.unwrap()).optional()),
    }),
  ),
});

export function SkillsForm({
  items,
  catalog,
}: {
  items: readonly StudentSkillDTO[];
  catalog: readonly SkillOption[];
}) {
  const t = useTranslations('profile.skills');
  const tCategory = useTranslations('profile.skillCategories');
  const router = useRouter();
  const guard = useStepUpGuard();
  const pickerId = useId();
  const [picked, setPicked] = useState('');
  const [saved, setSaved] = useState(false);
  const { mutateAsync } = usePutMySkills();
  const form = useApiForm(schema, {
    items: items.map((i) => ({ skill_id: i.skill_id, level: i.level ? String(i.level) : '' })),
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });
  const chosen = useWatch({ control: form.control, name: 'items' });

  const name = skillName(catalog, items);
  const taken = new Set(chosen.map((i) => i.skill_id));
  const available = catalog.filter((s) => !taken.has(s.skillId));
  const categories = [...new Set(available.map((s) => s.category))];
  const labels = Object.fromEntries(
    fields.map((field, i) => [`items.${i}.level`, t('level', { name: name(field.skill_id) })]),
  );

  return (
    <section aria-labelledby="skills-title">
      <h2 id="skills-title">{t('title')}</h2>
      <ApiForm
        id="skills"
        form={form}
        labels={labels}
        submit={(data) =>
          guard(async () => {
            setSaved(false);
            return okData(await mutateAsync({ data }));
          })
        }
        onSuccess={() => {
          form.reset(form.getValues());
          setSaved(true);
          router.refresh();
        }}
      >
        {fields.length === 0 ? <EmptyState title={t('empty')} /> : null}
        <CardList>
          {fields.map((field, i) => {
            const label = name(field.skill_id);
            return (
              <CardListItem key={field.id}>
                <SelectField
                  name={`items.${i}.level`}
                  empty={t('levelNone')}
                  options={LEVELS.map((value) => ({
                    value,
                    label: t('levelOption', { level: value }),
                  }))}
                />
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className={cn(buttonVariants({ variant: 'outline' }), 'whitespace-normal')}
                >
                  {t('remove', { name: label })}
                </button>
              </CardListItem>
            );
          })}
        </CardList>
        <p>
          <label htmlFor={pickerId}>{t('pick')}</label>
          <select id={pickerId} value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">{t('pickNone')}</option>
            {categories.map((category) => (
              <optgroup key={category} label={tCategory(category as never)}>
                {available
                  .filter((s) => s.category === category)
                  .map((s) => (
                    <option key={s.skillId} value={s.skillId}>
                      {s.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>{' '}
          <button
            type="button"
            onClick={() => {
              if (!picked) return;
              append({ skill_id: picked, level: '' });
              setPicked('');
            }}
          >
            {t('add')}
          </button>
        </p>
        <SubmitButton>{t('submit')}</SubmitButton>
        <SavedStatus saved={saved} />
      </ApiForm>
    </section>
  );
}
