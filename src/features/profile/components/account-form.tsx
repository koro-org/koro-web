'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import { useUpdateMe } from '@/lib/api/generated/endpoints/identity/identity';
import type { MeDTO } from '@/lib/api/generated/model';
import { UpdateMeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/** Hesap bilgileri (`updateMe`): ad, soyad, e-posta dili. Yalnız değişen alanlar gönderilir. */
const schema = z.object({
  first_name: filled(UpdateMeBody.shape.first_name.unwrap()),
  last_name: filled(UpdateMeBody.shape.last_name.unwrap()),
  locale: UpdateMeBody.shape.locale.unwrap(),
});

const LOCALES = UpdateMeBody.shape.locale.unwrap().options;

export function AccountForm({ me }: { me: Pick<MeDTO, 'first_name' | 'last_name' | 'locale'> }) {
  const t = useTranslations('profile.account');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const { mutateAsync } = useUpdateMe();
  const form = useApiForm(schema, {
    first_name: me.first_name,
    last_name: me.last_name,
    locale: me.locale,
  });
  return (
    <SectionCard aria-labelledby="account-title">
      <h2 id="account-title">{t('title')}</h2>
      <ApiForm
        id="account"
        form={form}
        labels={{
          first_name: t('firstName'),
          last_name: t('lastName'),
          locale: t('locale'),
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
        <TextField name="first_name" autoComplete="given-name" required />
        <TextField name="last_name" autoComplete="family-name" required />
        <RadioGroup
          name="locale"
          hint={t('localeHint')}
          options={LOCALES.map((value) => ({ value, label: t(`locales.${value}`) }))}
        />
        <SubmitButton>{t('submit')}</SubmitButton>
        <SavedStatus saved={saved} />
      </ApiForm>
    </SectionCard>
  );
}
