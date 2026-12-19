import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { ReviewQueue } from '@/features/admin/moderation/components/review-queue';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import {
  type adminListReviewQueueResponse,
  getAdminListReviewQueueUrl,
} from '@/lib/api/generated/endpoints/feed/feed';

export const generateMetadata = adminTitle('reviewQueue');

/** Ön onay kuyruğu (WEB-015; `adminListReviewQueue`). Önbelleksiz; karar formu her gönderide. */
export default async function Page({ params }: AdminRouteParams) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('admin.moderation.queue'),
      fetchMine<adminListReviewQueueResponse>(
        getAdminListReviewQueueUrl({ limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <ReviewQueue first={first} />
      </AdminPage>
    );
  });
}
