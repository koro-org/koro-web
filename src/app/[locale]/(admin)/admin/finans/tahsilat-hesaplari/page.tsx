import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import {
  CollectionAccountList,
  CreateCollectionAccountForm,
} from '@/features/admin/finance/collection-accounts/components/collection-accounts';
import { toCollectionAccountView } from '@/features/admin/finance/view';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminQueryLegalPartiesResponse,
  getAdminQueryLegalPartiesUrl,
} from '@/lib/api/generated/endpoints/parties/parties';
import {
  type adminListCollectionAccountsResponse,
  getAdminListCollectionAccountsUrl,
} from '@/lib/api/generated/endpoints/payments/payments';

export const generateMetadata = adminTitle('collectionAccounts');

/**
 * Koro tahsilat hesapları (WEB-017; 03 §5.16): bütün hesaplar en yeni önce (IBAN yalnız Go'nun maskeli değeri, BE-129), dört göz
 * adımları ve yeni hesap formu (yalnız fin; hesap Koro'nun tek `platform` hukuki tarafına bağlanır, sayfa onu bulur).
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const canCreate = canHint(ctx.roles, 'collectionAccountCreate');
    const [t, list, platform] = await Promise.all([
      getTranslations('admin.finance.collectionAccounts'),
      fetchMine<adminListCollectionAccountsResponse>(getAdminListCollectionAccountsUrl()),
      canCreate
        ? fetchMine<adminQueryLegalPartiesResponse>(getAdminQueryLegalPartiesUrl(), {
            search: { kind: 'platform', limit: 1 },
          })
        : null,
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <CollectionAccountList
          accounts={list.items.map(toCollectionAccountView)}
          me={ctx.userId}
          roles={ctx.roles}
          reauth={ctx.reauth}
        />
        {canCreate ? (
          <CreateCollectionAccountForm
            platformPartyId={platform?.items[0]?.party_id}
            reauth={ctx.reauth}
          />
        ) : null}
      </AdminPage>
    );
  });
}
