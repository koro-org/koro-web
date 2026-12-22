import { getTranslations } from 'next-intl/server';

import { AdminFormCard, AdminPage } from '@/features/admin/components/admin-page';
import { CreatePartyForm } from '@/features/admin/finance/legal-parties/components/party-forms';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminAction } from '@/features/admin/server/guard';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('newLegalParty');

/** Yeni alacaklı ya da Koro hukuki tarafı (WEB-017; okuma yok, oluşturma Go'nun kararı). */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  return guardAdminAction('legalPartyManage', async () => {
    const t = await getTranslations('admin.finance.legalParties');
    return (
      <AdminPage
        title={t('newTitle')}
        back={{ href: ADMIN_PATHS.finance.legalParties, label: t('back') }}
      >
        <AdminFormCard>
          <CreatePartyForm />
        </AdminFormCard>
      </AdminPage>
    );
  });
}
