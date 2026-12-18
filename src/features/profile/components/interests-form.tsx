'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { ChoiceGroup, SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import { useUpdateMyStudentProfile } from '@/lib/api/generated/endpoints/students/students';
import type { StudentProfileSelfDTO } from '@/lib/api/generated/model';
import {
  UpdateMyStudentProfileBody,
  updateMyStudentProfileBodyInterestsMax,
} from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { choiceArray } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { INTERESTS_SECTION_ID } from '@/lib/routes';

/**
 * İlgi alanları (BE-204, Q-57): sabit dokuz değer (sözleşmenin `interests` enum'u), etiketler kulüp kategorileriyle
 * aynı çeviri (`clubs.categories`; ayrı metin yok). En çok `INTERESTS_MAX` (sözleşmeden): sınıra ulaşınca seçilmemiş
 * kutular kapanır (Go fazlasını 422 ile reddeder). Kaydet her zaman bütün listeyi gönderir (`PATCH
 * /me/student-profile {interests}`; boş dizi temizler). Yalnız sahibinin önerilerinde kullanılır, kimse görmez.
 */
const INTERESTS_SCHEMA = UpdateMyStudentProfileBody.shape.interests.unwrap();
export const INTERESTS = INTERESTS_SCHEMA.element.options;
export const INTERESTS_MAX = updateMyStudentProfileBodyInterestsMax;

const schema = z.object({ interests: choiceArray(INTERESTS_SCHEMA) });

export function InterestsForm({ interests }: { interests: StudentProfileSelfDTO['interests'] }) {
  const t = useTranslations('profile.interests');
  const tCategory = useTranslations('clubs.categories');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const { mutateAsync } = useUpdateMyStudentProfile();
  const form = useApiForm(schema, { interests: [...interests] });

  return (
    // Öğeler arası 16 px; boş "Kaydedildi" canlı bölgesi (`:empty`) akıştan çıkar, altta boşluk bırakmaz.
    <SectionCard
      id={INTERESTS_SECTION_ID}
      aria-labelledby="interests-title"
      className="flex flex-col gap-4 bg-transparent p-5 sm:p-5 [&_form]:mb-0 [&_form]:flex [&_form]:flex-col [&_form]:items-start [&_form]:gap-4 [&_form>*]:my-0 [&_form>:empty]:absolute"
    >
      <h2 id="interests-title" className="my-0 text-lg leading-6 font-bold tracking-[-0.01em]">
        {t('title')}
      </h2>
      <ApiForm
        id="interests"
        form={form}
        labels={{ interests: t('label') }}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            return okData(await mutateAsync({ data: { interests: values.interests } }));
          })
        }
        onSuccess={() => {
          form.reset(form.getValues());
          setSaved(true);
          router.refresh();
        }}
      >
        <ChoiceGroup
          name="interests"
          max={INTERESTS_MAX}
          appearance="cip"
          hideLegend
          hint={t('hint', { max: INTERESTS_MAX })}
          options={INTERESTS.map((value) => ({ value, label: tCategory(value) }))}
        />
        <SubmitButton className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
          {t('submit')}
        </SubmitButton>
        <SavedStatus saved={saved} />
      </ApiForm>
    </SectionCard>
  );
}
