import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminAction } from '@/features/admin/server/guard';
import { AuditChainVerify, AuditSearch } from '@/features/admin/system/components/audit-search';
import { auditFilter, todayIn } from '@/features/audit/filters';
import { PageMessages } from '@/i18n/panel-messages';

export const generateMetadata = adminTitle('audit');

/**
 * Platform denetim kaydı (WEB-015; `adminQueryAuditEvents` POST gövdesi, `adminVerifyAuditChain`). Sunucuda okuma yok: her arama Go'da
 * denetlenir, arama yalnız düğmeyle ve ölçütler bileşen belleğinde. Varsayılan aralık son 30 gün (Türkiye günü, org
 * denetim kaydıyla aynı kural `auditFilter`).
 */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  return guardAdminAction('auditList', async () => {
    const t = await getTranslations('admin.audit');
    const today = todayIn(new Date());
    const range = auditFilter({}, today);
    return (
      <AdminPage title={t('title')}>
        <PageMessages namespaces={['audit.actions', 'audit.resources']}>
          <AuditSearch from={range.from} to={range.to} today={today} />
        </PageMessages>
        <AuditChainVerify from={today} to={today} />
      </AdminPage>
    );
  });
}
