'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useRef, useState } from 'react';
import { useFormContext, useFormState } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { optionalBirthDate } from '@/features/birth-date/birth-date';
import { BirthDateField } from '@/features/birth-date/components/birth-date-field';
import { AyarKarti } from '@/features/me/components/site-page';
import { Link, useRouter } from '@/i18n/navigation';
import { useUpdateMe } from '@/lib/api/generated/endpoints/identity/identity';
import type { MeDTO } from '@/lib/api/generated/model';
import { UpdateMeBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { DATA_REQUESTS_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { showsStudentSections } from '../student';

/**
 * Hesap bilgileri (`updateMe`): ad, soyad, e-posta dili, doğum tarihi. Yalnız değişen alanlar gönderilir. Ayarlar ›
 * Hesap'ta iki kart tek form: "Kişisel bilgiler" (ad, soyad, doğum tarihi) ve "Dil" (koro-design#3 D7: ayrı kart).
 * Gönder düğmesi kartlarda değil, değişiklik olunca formun altında beliren yapışkan "Kaydedilmemiş değişiklik var."
 * çubuğunda (koro-design `koro-kaydet-cubugu`, A12): Vazgeç (formu kayıtlı hâline döndürür) · Bilgilerimi güncelle.
 * Kaydedilince çubuk kalkar, odak "Kaydedildi." bildirimine geçer (düğme kaybolurken odak düşmesin).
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
  const ts = useTranslations('settings.account');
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
  // Yeni değişiklik varken "Kaydedildi." yazmaz: çubuk "Kaydedilmemiş değişiklik var." der.
  const showSaved = saved && !form.formState.isDirty;
  const birthDateEditable = !me.birth_date && showsStudentSections(me);
  const savedRef = useRef<HTMLDivElement>(null);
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
          savedRef.current?.focus();
          router.refresh();
        }}
      >
        {/* Kartlar arası boşluk `SettingsPage` sütunuyla aynı (20 px). */}
        <div className="flex flex-col gap-5 [&>*]:mb-0">
          <AyarKarti id="kisisel-bilgiler" title={ts('personalTitle')}>
            {/* `koro-hesap__cift`: ad ve soyad yan yana (640 altında alt alta). */}
            <div className="grid gap-x-3 gap-y-4 sm:grid-cols-2 [&>div]:mb-0">
              <TextField name="first_name" autoComplete="given-name" required />
              <TextField name="last_name" autoComplete="family-name" required />
            </div>
            {me.birth_date ? <StoredBirthDate value={me.birth_date} /> : null}
            {birthDateEditable ? <BirthDateField /> : null}
          </AyarKarti>
          {/* Kartın başlığı alanın adıdır: görünür etiket tekrar etmesin (erişilebilir ad yine "Dil"). */}
          <AyarKarti id="dil" title={t('locale')} className="[&_label]:sr-only">
            <SelectField
              name="locale"
              options={LOCALES.map((value) => ({ value, label: t(`locales.${value}`) }))}
            />
          </AyarKarti>
          <KaydetCubugu
            labels={{ group: t('unsaved'), body: t('unsavedBody'), discard: t('discard') }}
            onDiscard={() => {
              setSaved(false);
              form.reset();
            }}
          >
            {t('submit')}
          </KaydetCubugu>
          {/* Bildirim boşken akışta yer kaplamaz (`sr-only`; canlı bölge ekran okuyucuda kalır). */}
          <div ref={savedRef} tabIndex={-1} className={cn('outline-none', !showSaved && 'sr-only')}>
            <SavedStatus saved={showSaved} />
          </div>
        </div>
      </ApiForm>
    </>
  );
}

/**
 * Kaydedilmemiş değişiklik çubuğu (koro-design `koro-kaydet-cubugu`, A12): form kirlenince çizilir, sayfanın altına
 * yapışır (dar ekranda alt menünün üstünde). Gönder düğmesi burada; form temizken düğme yok.
 */
function KaydetCubugu({
  labels,
  onDiscard,
  children,
}: {
  labels: { group: string; body: string; discard: string };
  onDiscard: () => void;
  children: ReactNode;
}) {
  const { control } = useFormContext();
  const { isDirty } = useFormState({ control });
  if (!isDirty) return null;
  return (
    <div
      role="group"
      aria-label={labels.group}
      className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3 shadow-katman ring-[1.5px] ring-border ring-inset max-md:bottom-23"
    >
      <p className="my-0 font-semibold">{labels.body}</p>
      <div className="flex gap-2 [&>*]:mb-0">
        <button
          type="button"
          onClick={onDiscard}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          {labels.discard}
        </button>
        <SubmitButton className={buttonVariants({ size: 'sm' })}>{children}</SubmitButton>
      </div>
    </div>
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
