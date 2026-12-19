import { getTranslations } from 'next-intl/server';

import { panelEtiketClassName, panelSecimClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { AdminPage } from '@/features/admin/components/admin-page';
import { ADMIN_PAGE_SIZE } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { KVKK_TIME_ZONE } from '@/features/admin/privacy/forms';
import { dayRange, POLICY_PARAM } from '@/features/admin/privacy/list';
import { DestructionLogs } from '@/features/admin/privacy/retention/components/destruction-logs';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { FROM_PARAM, TO_PARAM } from '@/features/audit/filters';
import { fromZonedInput } from '@/features/events-manage/datetime';
import { fetchMine } from '@/features/me/server/fetch';
import type { SearchParams } from '@/features/org/list';
import {
  type adminListDestructionLogsResponse,
  type adminListRetentionPoliciesResponse,
  getAdminListDestructionLogsUrl,
  getAdminListRetentionPoliciesUrl,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { AdminListDestructionLogsParams } from '@/lib/api/generated/model';

export const generateMetadata = adminTitle('destructionLogs');

/**
 * İmha kayıtları (WEB-018; `adminListDestructionLogs`: DPO + pad). Süzgeçler (politika kodu, Türkiye günü aralığı)
 * kişisel değil: sayfanın adresinde, form aynı sayfaya GET. Politika seçenekleri saklama politikası listesinden.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const [t, policies] = await Promise.all([
      getTranslations('admin.privacy.destruction'),
      fetchMine<adminListRetentionPoliciesResponse>(getAdminListRetentionPoliciesUrl()),
    ]);
    const codes = policies.items.map((p) => p.code);
    const rawPolicy = search[POLICY_PARAM];
    const policy = codes.find((c) => c === (Array.isArray(rawPolicy) ? rawPolicy[0] : rawPolicy));
    const range = dayRange(search, FROM_PARAM, TO_PARAM, (local) =>
      fromZonedInput(local, KVKK_TIME_ZONE),
    );
    const query: AdminListDestructionLogsParams = {
      ...(policy ? { policy_code: policy } : {}),
      ...(range.from ? { from: range.from } : {}),
      ...(range.to ? { to: range.to } : {}),
    };
    const first = await fetchMine<adminListDestructionLogsResponse>(
      getAdminListDestructionLogsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
    );
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <form method="get" className="flex flex-wrap items-end gap-3" aria-label={t('filterLabel')}>
          <div className="flex min-w-0 max-w-full flex-col gap-1.5">
            <label className={panelEtiketClassName} htmlFor="destruction-policy">
              {t('policy')}
            </label>
            <select
              className={panelSecimClassName}
              id="destruction-policy"
              name={POLICY_PARAM}
              defaultValue={policy ?? ''}
            >
              <option value="">{t('allPolicies')}</option>
              {codes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-0 max-w-full flex-col gap-1.5">
            <label className={panelEtiketClassName} htmlFor="destruction-from">
              {t('from')}
            </label>
            <input
              className={panelSecimClassName}
              id="destruction-from"
              type="date"
              name={FROM_PARAM}
              defaultValue={range.fromDay ?? ''}
            />
          </div>
          <div className="flex min-w-0 max-w-full flex-col gap-1.5">
            <label className={panelEtiketClassName} htmlFor="destruction-to">
              {t('to')}
            </label>
            <input
              className={panelSecimClassName}
              id="destruction-to"
              type="date"
              name={TO_PARAM}
              defaultValue={range.toDay ?? ''}
            />
          </div>
          <button type="submit" className={buttonVariants()}>
            {t('filterSubmit')}
          </button>
        </form>
        <DestructionLogs key={JSON.stringify(query)} params={query} first={first} />
      </AdminPage>
    );
  });
}
