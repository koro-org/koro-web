import { getTranslations } from 'next-intl/server';

import { LinkRow } from '@/components/ui/link-row';
import { adminTitle } from '@/features/admin/metadata';
import { BreachCreateForm } from '@/features/admin/privacy/breaches/components/breach-forms';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { Link } from '@/i18n/navigation';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newBreach');

/**
 * İhlal kaydı aç (WEB-018; `adminCreateBreach`: DPO + pad). Sorumlu varsayılan olarak oturumdaki kişi. Kayıt açılınca
 * Go DPO'yu ve platform yöneticilerini hemen, sonra 48/24/6 saat kala yeniden uyarır. Sunucuda okuma yok.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  const t = await getTranslations('admin.privacy.breaches');
  return (
    <main id="main">
      <LinkRow>
        <Link href={ADMIN_PATHS.breaches}>{t('back')}</Link>
      </LinkRow>
      <h1>{t('createTitle')}</h1>
      <p>{t('createIntro')}</p>
      <BreachCreateForm me={ctx.userId} />
    </main>
  );
}
