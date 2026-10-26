import { getTranslations } from 'next-intl/server';

import { adminTitle } from '@/features/admin/metadata';
import { BreachList } from '@/features/admin/privacy/breaches/components/breach-list';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminListBreachesResponse,
  getAdminListBreachesUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { AdminListBreachesStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('breaches');

const STATUSES = Object.values(AdminListBreachesStatus);

/**
 * Kişisel veri ihlalleri (WEB-018; `adminListBreaches`: DPO + pad). Kurul bildirim süresi (72 saat) ve veri sorumlusu
 * bildirimi (24 saat) Go'nun son tarihleriyle; ihlal ayrıntısı önbelleksiz okunur, adrese yalnız durum süzgeci girer.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const [t, list] = await Promise.all([
      getTranslations('admin.privacy.breaches'),
      fetchMine<adminListBreachesResponse>(getAdminListBreachesUrl(status ? { status } : {})),
    ]);
    const now = new Date().toISOString();
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <p>
          <Link href={ADMIN_PATHS.newBreach}>{t('newLink')}</Link>
        </p>
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.breaches}
          name={STATUS_PARAM}
          current={status}
          options={[
            { label: t('all') },
            ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
          ]}
        />
        <BreachList breaches={list.items} me={ctx.userId} now={now} />
      </main>
    );
  });
}
