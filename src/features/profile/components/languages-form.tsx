'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import { usePutMyLanguages } from '@/lib/api/generated/endpoints/students/students';
import type { StudentLanguageDTO } from '@/lib/api/generated/model';
import { PutMyLanguagesBody } from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Diller (`putMyLanguages`): liste bütünüyle değişir (en çok 20; ISO 639 kodu, CEFR düzeyi ya da anadil; sınır
 * Go'da). Dil seçenekleri sık kullanılan ISO 639-1 kodlarıdır (yalnız seçim kolaylığı; adları çeviri dosyasında:
 * sunucu ve tarayıcı aynı metni üretir); profilde zaten olan başka bir kod da listede kalır (adı kodun kendisi).
 */
const LEVELS = PutMyLanguagesBody.shape.items.element.shape.level.options;
// prettier-ignore
export const COMMON_LANGUAGES = [
  'tr', 'en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'ru', 'ar',
  'fa', 'ku', 'az', 'el', 'bg', 'pl', 'sv', 'zh', 'ja', 'ko',
] as const;

const schema = z.object({ items: PutMyLanguagesBody.shape.items });

const isCommon = (code: string): code is (typeof COMMON_LANGUAGES)[number] =>
  (COMMON_LANGUAGES as readonly string[]).includes(code);

export function LanguagesForm({ items }: { items: readonly StudentLanguageDTO[] }) {
  const t = useTranslations('profile.languages');
  const tLevel = useTranslations('profile.languageLevels');
  const tName = useTranslations('profile.languageNames');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const { mutateAsync } = usePutMyLanguages();
  const form = useApiForm(schema, { items: items.map((i) => ({ ...i })) });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });

  const codes = [...new Set([...COMMON_LANGUAGES, ...items.map((i) => i.language_code)])];
  const languageOptions = codes.map((value) => ({
    value,
    label: isCommon(value) ? tName(value) : value,
  }));
  const labels = Object.fromEntries(
    fields.flatMap((_, i) => [
      [`items.${i}.language_code`, t('language', { n: i + 1 })],
      [`items.${i}.level`, t('level', { n: i + 1 })],
    ]),
  );

  return (
    <SectionCard aria-labelledby="languages-title">
      <h2 id="languages-title">{t('title')}</h2>
      <ApiForm
        id="languages"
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
        {fields.map((field, i) => (
          <fieldset key={field.id}>
            <legend>{t('entry', { n: i + 1 })}</legend>
            <SelectField name={`items.${i}.language_code`} options={languageOptions} required />
            <SelectField
              name={`items.${i}.level`}
              options={LEVELS.map((value) => ({ value, label: tLevel(value) }))}
              required
            />
            <button
              type="button"
              onClick={() => remove(i)}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('remove', { n: i + 1 })}
            </button>
          </fieldset>
        ))}
        <p>
          <button
            type="button"
            onClick={() => append({ language_code: 'en', level: 'B1' })}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('add')}
          </button>
        </p>
        <SubmitButton>{t('submit')}</SubmitButton>
        <SavedStatus saved={saved} />
      </ApiForm>
    </SectionCard>
  );
}
