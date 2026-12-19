import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { RetentionPolicies } from '@/features/admin/privacy/retention/components/retention-policies';
import { policyState } from '@/features/admin/privacy/retention/model';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminListRetentionPoliciesResponse,
  getAdminListRetentionPoliciesUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';

export const generateMetadata = adminTitle('retentionPolicies');

/**
 * Saklama süreleri (WEB-018; `adminListRetentionPolicies`: DPO + pad; güncelleme yalnız DPO). Kişi verisi yok.
 * Sayfa başında özet: kaç politika gerçekten siliyor, kaçı hukuk onayı beklediği için yalnız deneme koşuyor.
 */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, list] = await Promise.all([
      getTranslations('admin.privacy.retention'),
      fetchMine<adminListRetentionPoliciesResponse>(getAdminListRetentionPoliciesUrl()),
    ]);
    const states = list.items.map(policyState);
    const count = (s: string) => states.filter((x) => x === s).length;
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <p>
          {t('summary', {
            live: count('live'),
            dryRun: count('dryRun'),
            disabled: count('disabled'),
            noSweeper: count('noSweeper'),
          })}
        </p>
        <RetentionPolicies
          policies={list.items}
          reauth={ctx.reauth}
          canManage={canHint(ctx.roles, 'retentionManage')}
        />
      </AdminPage>
    );
  });
}
