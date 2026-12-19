import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { OfferingReviewList } from '@/features/admin/catalog/components/offering-reviews';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminListOfferingReviewQueueResponse,
  getAdminListOfferingReviewQueueUrl,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';

export const generateMetadata = adminTitle('offerings');

/** Platform onayı bekleyen teklifler (WEB-015; `adminListOfferingReviewQueue`). Önbelleksiz; tarafın 403'ü taraf notu (BE-256). */
export default async function Page({ params }: AdminRouteParams) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('admin.offerings'),
      fetchMine<adminListOfferingReviewQueueResponse>(
        getAdminListOfferingReviewQueueUrl({ limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <ProblemAudienceProvider audience="party">
          <OfferingReviewList first={first} me={ctx.userId} />
        </ProblemAudienceProvider>
      </AdminPage>
    );
  });
}
