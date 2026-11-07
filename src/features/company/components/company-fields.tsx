'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { SelectField, TextField } from '@/components/forms/fields';
import { SIZE_BANDS } from '@/features/companies/view';

/**
 * Şirket alanları (sektör kodu, çalışan aralığı, merkez şehri, e-posta alan adı): profil düzenleme
 * (`CompanyDetailsForm`, `updateOrg`) ve şirket kaydı (`CompanyCreateForm`, `createCompany`; WEB-036) aynı girdileri
 * ve etiketleri kullanır. Şema her formun kendi gövde şemasından gelir (Orval Zod; kural kopyası yok). Sözleşmede sektör
 * kataloğu yok: `sector_code` desenli serbest metindir. Alanlar `ApiForm` içinde çizilir.
 */
/** Go `body.email_domain` 422'si kodsuzdur (ücretsiz, bölgesel, tek kullanımlık sağlayıcı; BE-183): alanın kuralı söylenir. */
export const COMPANY_FIELD_INVALID = { email_domain: 'company.details.emailDomainInvalid' };

export function useCompanyFieldLabels() {
  const t = useTranslations('company.details');
  return {
    sector_code: t('sector'),
    size_band: t('size'),
    hq_city: t('hqCity'),
    email_domain: t('emailDomain'),
  };
}

export function CompanyFields({
  required = false,
  emailDomainHint,
}: {
  /** Kayıtta sektör ve çalışan aralığı zorunlu (`CreateCompanyInputBody.required`); düzenlemede değil. */
  required?: boolean;
  emailDomainHint: ReactNode;
}) {
  const t = useTranslations('company.details');
  const tSize = useTranslations('companies.sizeBands');
  return (
    <>
      <TextField name="sector_code" spellCheck={false} hint={t('sectorHint')} required={required} />
      <SelectField
        name="size_band"
        empty={t('chooseSize')}
        options={SIZE_BANDS.map((value) => ({ value, label: tSize(value) }))}
        required={required}
      />
      <TextField name="hq_city" autoComplete="address-level2" />
      <TextField
        name="email_domain"
        spellCheck={false}
        autoCapitalize="off"
        hint={emailDomainHint}
      />
    </>
  );
}
