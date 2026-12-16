'use client';

import { useTranslations } from 'next-intl';

/**
 * Şirket alanlarının etiketleri (sektör kodu, çalışan aralığı, merkez şehir, e-posta alan adı): ayarlardaki şirket
 * profili (`CompanySettingsForm`, `updateOrg`) ve şirket kaydı (`CompanyCreateForm`, `createCompany`; WEB-036) aynı
 * etiketleri kullanır; girdiler her formun düzeninde (WEB-114). Sözleşmede sektör kataloğu yok: `sector_code` desenli
 * serbest metindir.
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
