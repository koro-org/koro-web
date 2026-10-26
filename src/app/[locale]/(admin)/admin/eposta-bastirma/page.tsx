import { getTranslations } from 'next-intl/server';

import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { EmailSuppressions } from '@/features/admin/system/components/email-suppressions';

export const generateMetadata = adminTitle('emailSuppressions');

/**
 * E-posta bastırma listesi (WEB-015; break-glass). Sunucuda okuma yok: her okuma gerekçe ister ve Go'da denetlenir;
 * adres, gerekçe ve sonuçlar bileşen belleğinde.
 */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  const t = await getTranslations('admin.suppressions');
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <EmailSuppressions />
    </main>
  );
}
