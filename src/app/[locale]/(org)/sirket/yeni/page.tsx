import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { Ikincil } from '@/components/koro/panel/panel-p2';
import { areaLinks } from '@/features/auth/areas';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { loadCompanySectors } from '@/features/companies/data';
import { CompanyCreateForm } from '@/features/company/components/company-create-form';
import { companyTitle } from '@/features/company/metadata';
import { LEGAL_PATHS } from '@/features/legal/paths';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { Link } from '@/i18n/navigation';

export const generateMetadata = companyTitle('create');

/**
 * Şirket kaydı (WEB-036, Q-33 → WEB-114 koro-design `basvuru.html`): "Yeni şirket başvurusu" formu (başlık formun
 * içinde: gönderilince "Şirket kaydın alındı" olur), sonda aydınlatma notu. Kabuk dışı sayfa (yalın üst çubuk,
 * `OrgPlainFrame`, D12); oturum ister (proxy `/sirket` altını korur); kimin kayıt açabileceğine Go karar verir.
 */
export default async function Page({ params }: LocaleParams) {
  const locale = await initLocale(params);
  await connection(); // sektör kataloğu istek anında; derlemede Go ve çalışma zamanı env'i yok
  const [t, sectors, me] = await Promise.all([
    getTranslations('company.create'),
    loadCompanySectors(locale),
    getCurrentUser(),
  ]);
  return (
    <main id="main" data-density="panel" className="flex flex-col gap-8">
      <CompanyCreateForm
        sectors={sectors}
        hasCompany={areaLinks(me).some((area) => area.key === 'company')}
      />
      <Ikincil>
        {t.rich('privacy', {
          link: (chunks) => <Link href={LEGAL_PATHS.privacy_notice}>{chunks}</Link>,
        })}
      </Ikincil>
    </main>
  );
}
