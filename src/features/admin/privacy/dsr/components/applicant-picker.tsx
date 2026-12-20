'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';

import { describedBy, useField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { ItemSearch, SEARCH_Q_MIN, type SearchPage } from '@/components/item-search';
import { Button } from '@/components/ui/button';
import { FieldError, FieldHint, fieldClasses } from '@/components/ui/field';
import { adminQueryUsers } from '@/lib/api/generated/endpoints/identity/identity';
import { adminQueryUsersBodyQMax } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';

import { APPLICANT_PAGE_SIZE, type ApplicantRow, toApplicantRow } from '../applicant';

/**
 * Başvuru kayıt formunda başvuranın hesabını seçme (WEB-180, UX `kvkk-kullanici-sec`). Görevli formdan ayrılmadan
 * kullanıcıyı arar ve seçer. Seçilen hesabın kimliği formun `user_id` değeridir. Arama `adminQueryUsers` ile yapılır
 * (POST gövdesi, BE-128). Ölçüt, sonuçlar ve seçim yalnız bu bileşenin belleğindedir. Adres, geçmiş, sorgu önbelleği
 * ve tarayıcı deposu kullanılmaz. Arama kutusu formun alanı değildir ve Enter formu göndermez (`ItemSearch`). Arama
 * yalnız düğmeyle yapılır, çünkü Go her aramayı bulunan kişilerle denetim kaydına yazar. Satırda yalnız ad ve maskeli
 * e-posta görünür (`toApplicantRow`). Seçim yapılınca arama ve sonuçlar ekrandan kalkar. "Başka hesap seç" seçimi
 * temizler ve aramayı boş açar. Başvuranın "hesabı yok" seçeneğine geçilince bileşen sökülür. Formdaki kimlik
 * değerini `DsrCreateForm` temizler.
 */
export function ApplicantPicker({ selfId }: { selfId: string }) {
  const t = useTranslations('admin.privacy.dsr.create.find');
  const guard = useStepUpGuard();
  const { setValue } = useFormContext();
  const userId = useWatch({ name: 'user_id' }) as string | undefined;
  const { inputId, label, error, errorId } = useField('user_id');
  const group = useRef<HTMLFieldSetElement>(null);
  const [picked, setPicked] = useState<ApplicantRow>();
  // Form değeri tek kaynak: kimlik başka yoldan temizlenirse seçim de görünmez.
  const selected = picked && picked.value === userId ? picked : undefined;

  const hint = t('hint', { min: SEARCH_Q_MIN });
  const account = (row: ApplicantRow) =>
    [row.name ?? t('noName'), row.email].filter(Boolean).join(' · ');

  const search: SearchPage<ApplicantRow> = (q, cursor) =>
    guard(async () => {
      const page = okData(
        await adminQueryUsers(
          { q, limit: APPLICANT_PAGE_SIZE, ...(cursor ? { cursor } : {}) },
          NO_STORE,
        ),
      );
      return {
        items: page.items.map((user) => toApplicantRow(user, selfId)),
        next_cursor: page.next_cursor,
      };
    });

  const pick = (row: ApplicantRow) => {
    setPicked(row);
    setValue('user_id', row.value, { shouldDirty: true, shouldValidate: true });
  };

  const clear = () => {
    setPicked(undefined);
    setValue('user_id', '', { shouldDirty: true });
    group.current?.focus();
  };

  return (
    <fieldset
      ref={group}
      id={inputId}
      tabIndex={-1}
      aria-describedby={describedBy(error ? errorId : false)}
      className={fieldClasses.fieldset}
    >
      <legend className={fieldClasses.legend}>{label}</legend>
      {error ? (
        <FieldError id={errorId} className={fieldClasses.groupError}>
          {error}
        </FieldError>
      ) : null}
      {selected ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p ref={focusOnMount} tabIndex={-1} className="m-0">
            {t('selected', { account: account(selected) })}
          </p>
          <Button variant="outline" size="sm" onClick={clear}>
            {t('change')}
          </Button>
        </div>
      ) : (
        <>
          {/* Arama kutusunun ipucu ekran okuyucuya kutunun açıklamasıyla gider (`ItemSearch`); burada görünür kopya. */}
          <FieldHint aria-hidden="true" className="mb-2">
            {hint}
          </FieldHint>
          <ItemSearch
            compact
            search={search}
            onPick={pick}
            title={t('title')}
            intro={hint}
            query={{ label: t('q'), hint, max: adminQueryUsersBodyQMax }}
            empty={t('empty')}
            unavailable={t('own')}
            renderRow={account}
            pickLabel={(row) => t('pickLabel', { account: account(row) })}
          />
        </>
      )}
    </fieldset>
  );
}
