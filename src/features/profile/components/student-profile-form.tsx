'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { useRouter } from '@/i18n/navigation';
import { useUpdateMyStudentProfile } from '@/lib/api/generated/endpoints/students/students';
import type { StudentProfileSelfDTO } from '@/lib/api/generated/model';
import {
  UpdateMyStudentProfileBody,
  updateMyStudentProfileBodyClassYearMax,
} from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import type { DepartmentOption } from '../catalog';

/**
 * Öğrenci profilinin temel alanları (`updateMyStudentProfile`, kısmi). Boş metin isteğe bağlı alanı temizler
 * (sözleşme); yalnız değişen alanlar gönderilir. Üniversite öğrenci doğrulamasından gelir, değiştirilemez. Bölüm
 * listesi üniversitenin public bölümleridir; seçilen öğrenim düzeyine göre süzülür (yalnız kolaylık; geçerliliğine
 * Go karar verir: `students.unknown_department`).
 */
const B = UpdateMyStudentProfileBody.shape;
const DEGREE_LEVELS = B.degree_level.unwrap().options;
const CLASS_YEARS = Array.from({ length: updateMyStudentProfileBodyClassYearMax }, (_, i) =>
  String(i + 1),
);

const schema = z.object({
  headline: B.headline.unwrap(),
  about: B.about.unwrap(),
  city: B.city.unwrap(),
  degree_level: B.degree_level.unwrap(),
  class_year: blankAsUndefined(z.coerce.number().pipe(B.class_year.unwrap()).optional()),
  expected_graduation: B.expected_graduation.unwrap(),
  department_id: B.department_id.unwrap(),
});

export function StudentProfileForm({
  profile,
  departments,
}: {
  profile: StudentProfileSelfDTO;
  departments: readonly DepartmentOption[];
}) {
  const t = useTranslations('profile.student');
  const tDegree = useTranslations('profile.degreeLevels');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const { mutateAsync } = useUpdateMyStudentProfile();
  const form = useApiForm(schema, {
    headline: profile.headline ?? '',
    about: profile.about ?? '',
    city: profile.city ?? '',
    degree_level: profile.degree_level,
    class_year: profile.class_year ? String(profile.class_year) : '',
    expected_graduation: profile.expected_graduation ?? '',
    department_id: profile.department?.department_id ?? '',
  });
  const degree = useWatch({ control: form.control, name: 'degree_level' });
  const current = profile.department?.department_id;
  const departmentOptions = departments
    .filter((d) => d.degreeLevel === degree || d.departmentId === current)
    .map((d) => ({ value: d.departmentId, label: d.name }));

  return (
    <SectionCard aria-labelledby="student-profile-title">
      <h2 id="student-profile-title">{t('title')}</h2>
      <DescriptionList>
        <dt>{t('university')}</dt>
        <dd>{profile.university.name}</dd>
        <dt>{t('status')}</dt>
        <dd>{t(`statuses.${profile.status}`)}</dd>
      </DescriptionList>
      <ApiForm
        id="student-profile"
        form={form}
        labels={{
          headline: t('headline'),
          about: t('about'),
          city: t('city'),
          degree_level: t('degreeLevel'),
          class_year: t('classYear'),
          expected_graduation: t('expectedGraduation'),
          department_id: t('department'),
        }}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            return okData(
              await mutateAsync({ data: dirtyValues(values, form.formState.dirtyFields) }),
            );
          })
        }
        onSuccess={() => {
          form.reset(form.getValues());
          setSaved(true);
          router.refresh();
        }}
      >
        <TextField name="headline" hint={t('headlineHint')} />
        <TextAreaField name="about" rows={6} />
        <TextField name="city" autoComplete="address-level2" />
        <SelectField
          name="degree_level"
          options={DEGREE_LEVELS.map((value) => ({ value, label: tDegree(value) }))}
          required
        />
        <SelectField name="department_id" empty={t('departmentNone')} options={departmentOptions} />
        <SelectField
          name="class_year"
          empty={t('classYearNone')}
          options={CLASS_YEARS.map((value) => ({
            value,
            label: t('classYearOption', { year: value }),
          }))}
        />
        <TextField name="expected_graduation" type="month" hint={t('expectedGraduationHint')} />
        <SubmitButton>{t('submit')}</SubmitButton>
        <SavedStatus saved={saved} />
      </ApiForm>
    </SectionCard>
  );
}
