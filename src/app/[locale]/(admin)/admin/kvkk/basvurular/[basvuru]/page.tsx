import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { AdminPage } from '@/features/admin/components/admin-page';
import { adminTitle } from '@/features/admin/metadata';
import { DsrActions } from '@/features/admin/privacy/dsr/components/dsr-actions';
import { DsrDetail } from '@/features/admin/privacy/dsr/components/dsr-detail';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMineVersioned } from '@/features/me/server/fetch';
import {
  type adminGetDataRequestResponse,
  getAdminGetDataRequestUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('dataRequest');

/**
 * Başvuru ayrıntısı ve işlemleri (WEB-018; `adminGetDataRequest` + ETag). Önbelleksiz sunucu okuması; kişi bilgisi
 * yalnız sunucu bileşeninde çizilir. Platform yöneticisi yalnız ikinci onay bekleyen başvuruyu görür (diğeri Go'da 404).
 */
export default async function Page({ params }: AdminRouteParams<{ basvuru: string }>) {
  const ctx = await openAdminPage(params);
  const { basvuru } = await params;
  if (!isUuid(basvuru)) notFound();
  return guardAdminPage(async () => {
    const [t, { data: dsr, etag }] = await Promise.all([
      getTranslations('admin.privacy.dsr'),
      fetchMineVersioned<adminGetDataRequestResponse>(getAdminGetDataRequestUrl(basvuru)),
    ]);
    return (
      <AdminPage
        title={t(`types.${dsr.type}`)}
        back={{ href: ADMIN_PATHS.dataRequests, label: t('back') }}
      >
        <DsrDetail dsr={dsr} me={ctx.userId} canReadUsers={canHint(ctx.roles, 'userSearch')} />
        <DsrActions
          dsr={{
            dsr_id: dsr.dsr_id,
            status: dsr.status,
            type: dsr.type,
            user_id: dsr.user_id,
            assigned_to: dsr.assigned_to,
            identity_verified_at: dsr.identity_verified_at,
            first_approver: dsr.first_approver,
            second_approver: dsr.second_approver,
            export_available: dsr.export_available,
            response_summary: dsr.response_summary,
          }}
          etag={etag}
          me={ctx.userId}
          roles={ctx.roles}
          reauth={ctx.reauth}
        />
      </AdminPage>
    );
  });
}
