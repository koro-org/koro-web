'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { optionalBirthDate } from '@/features/birth-date/birth-date';
import { BirthDateField } from '@/features/birth-date/components/birth-date-field';
import { Link, useRouter } from '@/i18n/navigation';
import { useUpdateMe } from '@/lib/api/generated/endpoints/identity/identity';
import type { MeDTO } from '@/lib/api/generated/model';
import { UpdateMeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { DATA_REQUESTS_PATH } from '@/lib/routes';

import { showsStudentSections } from '../student';

/**
 * Hesap bilgileri (`updateMe`): ad, soyad, e-posta dili, doğum tarihi. Yalnız değişen alanlar gönderilir.
 * Doğum tarihi bir kez yazılır (BE-202): varsa salt okunur + düzeltmenin yolu (kişisel veri başvurusu); yoksa yalnız
 * öğrenci bölümleri olan hesapta isteğe bağlı alan (boş bırakılırsa gönderilmez; öğrenci olmayan personadan tarih
 * istenmez, öğrenci doğrulaması formu kendisi ister). Go farklı tarihi 409 `identity.birth_date_locked` ile reddeder;
 * o yamadaki öteki değişiklikler de uygulanmaz (ileti form düzeyinde).
 */
const schema = z.object({
  first_name: filled(UpdateMeBody.shape.first_name.unwrap()),
  last_name: filled(UpdateMeBody.shape.last_name.unwrap()),
  locale: UpdateMeBody.shape.locale.unwrap(),
  birth_date: optionalBirthDate,
});

const LOCALES = UpdateMeBody.shape.locale.unwrap().options;

export function AccountForm({
  me,
}: {
  me: Pick<
    MeDTO,
    'first_name' | 'last_name' | 'locale' | 'birth_date' | 'signup_persona' | 'student'
  >;
}) {
  const t = useTranslations('profile.account');
  const tb = useTranslations('birthDate');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const { mutateAsync } = useUpdateMe();
  const form = useApiForm(schema, {
    first_name: me.first_name,
    last_name: me.last_name,
    locale: me.locale,
    birth_date: '',
  });
  const birthDateEditable = !me.birth_date && showsStudentSections(me);
  // Ayarlar › Hesap'ın "Kişisel bilgiler" kartında (başlık kartın; WEB-111).
  return (
    <>
      <ApiForm
        id="account"
        form={form}
        labels={{
          first_name: t('firstName'),
          last_name: t('lastName'),
          locale: t('locale'),
          ...(birthDateEditable ? { birth_date: tb('field') } : {}),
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
        {/* `koro-hesap__cift`: ad ve soyad yan yana (640 altında alt alta). */}
        <div className="mb-4 grid gap-x-3 gap-y-4 sm:grid-cols-2 [&>div]:mb-0">
          <TextField name="first_name" autoComplete="given-name" required />
          <TextField name="last_name" autoComplete="family-name" required />
        </div>
        {me.birth_date ? <StoredBirthDate value={me.birth_date} /> : null}
        {birthDateEditable ? <BirthDateField /> : null}
        <SelectField
          name="locale"
          options={LOCALES.map((value) => ({ value, label: t(`locales.${value}`) }))}
        />
        <SubmitButton>{t('submit')}</SubmitButton>
        <SavedStatus saved={saved} />
      </ApiForm>
    </>
  );
}

/**
 * Kayıtlı doğum tarihi (`koro-ayar-salt`): değiştirilemez; yanlışsa düzeltme kişisel veri başvurusuyla (KVKK md. 11):
 * "Düzeltmek için KVKK talebi oluştur."
 */
function StoredBirthDate({ value }: { value: string }) {
  const tb = useTranslations('birthDate');
  const format = useFormatter();
  return (
    <div className="mb-4 flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{tb('field')}</span>
      <p className="m-0 text-[17px] leading-[26px]">
        <time dateTime={value}>
          {format.dateTime(new Date(value), { dateStyle: 'long', timeZone: 'UTC' })}
        </time>
      </p>
      <p className="m-0 text-sm text-muted-foreground">
        {tb.rich('account.correction', {
          link: (chunks) => (
            <Link href={DATA_REQUESTS_PATH} className="font-semibold text-primary underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
