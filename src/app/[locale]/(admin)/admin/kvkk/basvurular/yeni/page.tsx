import { getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { adminTitle } from '@/features/admin/metadata';
import { DsrCreateForm } from '@/features/admin/privacy/dsr/components/dsr-create-form';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { Link } from '@/i18n/navigation';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newDataRequest');

/**
 * Elden/posta/KEP/e-posta başvurusunun kaydı (WEB-018; `adminCreateDataRequest`, yalnız DPO). Sunucuda okuma yok;
 * kişi bilgisi yalnız formun belleğinde. Yetki Go'da (rolü olmayana gönderimde 403).
 */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  const t = await getTranslations('admin.privacy.dsr.create');
  return (
    <main id="main">
      <LinkRow>
        <Link href={ADMIN_PATHS.dataRequests}>{t('back')}</Link>
      </LinkRow>
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <DsrCreateForm />
    </main>
  );
}
