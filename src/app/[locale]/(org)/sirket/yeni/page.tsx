import { getTranslations } from 'next-intl/server';

import { CompanyCreateForm } from '@/features/company/components/company-create-form';
import { companyTitle } from '@/features/company/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = companyTitle('create');

/**
 * Şirket kaydı (WEB-036, Q-33: herkese açık, platform admin onaylayana kadar `pending_review`). Oturum ister (proxy
 * `/sirket` altını korur); kimin kayıt açabileceğine Go karar verir (reşit, platform rolü yok; 03 k-cmp).
 */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const t = await getTranslations('company.create');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <p>{t('eligibility')}</p>
      <CompanyCreateForm />
    </main>
  );
}
