import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { LinkRow } from '@/components/ui/link-row';
import { adminTitle } from '@/features/admin/metadata';
import { ReportDetail } from '@/features/admin/moderation/components/report-detail';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { ForbiddenScreen } from '@/features/org/components/org-forbidden';
import { Link } from '@/i18n/navigation';
import {
  type adminGetReportResponse,
  getAdminGetReportUrl,
} from '@/lib/api/generated/endpoints/feed/feed';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('report');

/**
 * Şikâyet ayrıntısı ve kararı (WEB-015; `adminGetReport`). Önbelleksiz; şikâyet edenin kimliği yalnız burada. Moderasyon
 * rolündeki kişiye düz 403 `forbidden`: şikâyette taraf (BE-183; BE-194'ten beri gönderi ve org hedefinde de), başka
 * bir moderatör ele almalı. Yeni şikâyet bildiriminin bağlantısı (`/admin/reports/{report_id}`) da buraya açılır: hata
 * sayfası değil, aynı metin.
 */
export default async function Page({ params }: AdminRouteParams<{ sikayet: string }>) {
  const ctx = await openAdminPage(params);
  const { sikayet } = await params;
  if (!isUuid(sikayet)) notFound();
  return guardAdminPage(
    async () => {
      const [t, report] = await Promise.all([
        getTranslations('admin.moderation.report'),
        fetchMine<adminGetReportResponse>(getAdminGetReportUrl(sikayet)),
      ]);
      return (
        <main id="main">
          <LinkRow>
            <Link href={ADMIN_PATHS.reports}>{t('back')}</Link>
          </LinkRow>
          <h1>{t('title')}</h1>
          <ReportDetail
            report={report}
            me={ctx.userId}
            canSuspendOrg={canHint(ctx.roles, 'orgSuspendPosting')}
            canReadUsers={canHint(ctx.roles, 'userSearch')}
            canReadResolvedMessages={canHint(ctx.roles, 'reportedMessagesResolved')}
          />
        </main>
      );
    },
    (code) =>
      code === 'forbidden' && canHint(ctx.roles, 'moderation') ? <ReportInterested /> : undefined,
  );
}

async function ReportInterested() {
  const t = await getTranslations('admin.moderation.report');
  return (
    <ForbiddenScreen title={t('title')} fallback={t('interested')}>
      <LinkRow>
        <Link href={ADMIN_PATHS.reports}>{t('back')}</Link>
      </LinkRow>
    </ForbiddenScreen>
  );
}
